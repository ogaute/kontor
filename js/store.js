// Data layer: live copies of the Firestore collections and every write. Views read S and are told about changes
// through onStoreChange(). Desk writes are fired without await (see the NB in README: offline they never settle);
// meeting room bookings use a transaction, which needs a connection, so those are awaited.
import { byOrder, newId } from "./util.js";
import { ALL_DAYS, GUEST_DAYS, today, isWeekend, roomDayId, slotId, slotState, conflicts, validBooking, fmtSpan } from "./logic.js";
import { onSnapshot, query, where, setDoc, updateDoc, deleteDoc, doc, writeBatch, runTransaction, serverTimestamp,
  db, usersCol, roomsCol, desksCol, roomDaysCol, deskSlotsCol, settingsCol } from "./firebase.js";

export const S = {
  me: null,             // { uid, name, email, admin }
  users: [],            // [{ id (= uid), name, email, admin, confirmed: [slotId] (days the owner has said they are coming) }]
  rooms: [],            // [{ id, name, type: "meeting" | "office", capacity, order }]
  desks: [],            // [{ id, name, roomId, ownerUid, ownerDays (the owner's fixed weekdays, 1–5), order }]
  roomDays: new Map(),  // roomDayId -> { roomId, date, bookings: [{ id, start, end, title, uid, name }] }  (today and later)
  slots: new Map(),     // slotId -> { deskId, date, status: "booked" | "free", uid, name }      (today and later)
  guestDays: GUEST_DAYS, // how many days ahead others can book an owned desk (settings/app)
  status: { text: "kobler til…", cls: "" },
  denied: false,
  loaded: new Set(),    // what has arrived since login (the same names as in onStoreChange)
};

const listeners = [];
// fn(what) with what = "users" | "rooms" | "desks" | "roomDays" | "slots" | "settings" | "status"
export const onStoreChange = (fn) => { listeners.push(fn); };
const emit = (what) => { S.loaded.add(what); listeners.forEach((fn) => fn(what)); };

let unsubs = [];
function stop() { unsubs.forEach((u) => u()); unsubs = []; }
const docs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

export function subscribe(user) {
  stop();
  const uid = user.uid;
  const name = user.displayName || (user.email || "").split("@")[0];
  S.me = { uid, name, email: user.email || "", admin: false };
  S.denied = false;
  S.loaded = new Set();
  // Keep a profile so others can see the name and admins can pick desk owners. "admin" is never written here.
  setDoc(doc(usersCol, uid), { name, email: S.me.email, lastSeen: serverTimestamp() }, { merge: true }).catch(console.error);

  const from = today();
  const denied = (err) => {
    console.error(err);
    S.denied = true;
    S.status = { text: "ingen tilgang", cls: "off" };
    emit("status");
  };
  unsubs = [
    onSnapshot(usersCol, (s) => {
      S.users = docs(s).sort((a, b) => String(a.name).localeCompare(String(b.name), "nb"));
      const mine = S.users.find((u) => u.id === uid);
      S.me.admin = !!mine?.admin;
      if (mine?.name) S.me.name = mine.name;
      emit("users");
    }, denied),
    onSnapshot(roomsCol, (s) => { S.rooms = docs(s).sort(byOrder); emit("rooms"); }, denied),
    onSnapshot(desksCol, (s) => { S.desks = docs(s).sort(byOrder); emit("desks"); }, denied),
    // Not being able to read the settings (rules not published yet) must not lock anyone out: keep the default
    onSnapshot(settingsCol, (s) => {
      S.guestDays = docs(s).find((d) => d.id === "app")?.guestDays ?? GUEST_DAYS;
      emit("settings");
    }, console.error),
    onSnapshot(query(roomDaysCol, where("date", ">=", from)), (s) => {
      S.roomDays = new Map(docs(s).map((d) => [d.id, d]));
      emit("roomDays");
    }, denied),
    onSnapshot(query(deskSlotsCol, where("date", ">=", from)), { includeMetadataChanges: true }, (s) => {
      S.slots = new Map(docs(s).map((d) => [d.id, d]));
      const offline = s.metadata.fromCache && !navigator.onLine;
      S.status = { text: offline ? "frakoblet" : (s.metadata.hasPendingWrites ? "synker…" : "live"), cls: offline ? "off" : "on" };
      emit("status");
      emit("slots");
    }, denied),
  ];
}
export function unsubscribeAll() {
  stop();
  Object.assign(S, { me: null, users: [], rooms: [], desks: [], roomDays: new Map(), slots: new Map(), loaded: new Set() });
}

// ---------- reading ----------
export const userName = (uid) => S.users.find((u) => u.id === uid)?.name || "ukjent";
export const deskById = (id) => S.desks.find((d) => d.id === id);
export const roomById = (id) => S.rooms.find((r) => r.id === id);
export const meetingRooms = () => S.rooms.filter((r) => r.type !== "office");
export const officeRooms = () => S.rooms.filter((r) => r.type === "office");
export const roomBookings = (roomId, date) =>
  [...(S.roomDays.get(roomDayId(roomId, date))?.bookings || [])].sort((a, b) => a.start - b.start);
export const stateOf = (desk, date) => slotState(desk, S.slots.get(slotId(desk.id, date)), S.me.uid, date);
// Occupied desks in an office on a day: booked, or the owner sits there. Only workdays from today on (past days are not loaded).
export const desksInUse = (roomId, date) => (date < today() || isWeekend(date) ? 0
  : S.desks.filter((d) => d.roomId === roomId && stateOf(d, date).kind !== "free").length);

// ---------- meeting rooms ----------
const dayRef = (roomId, date) => doc(roomDaysCol, roomDayId(roomId, date));
const dayDoc = (roomId, date, bookings) => ({ roomId, date, bookings, updatedAt: serverTimestamp() });

// Create or change a booking. `old` = { roomId, date } of the booking being edited, so it can move room or day.
// One document per room and day holds all its bookings, so the transaction makes double booking impossible.
export async function saveRoomBooking(b, old) {
  const err = validBooking(b);
  if (err) throw new Error(err);
  const entry = { id: b.id || newId(), start: b.start, end: b.end, title: b.title || "", uid: b.uid || S.me.uid, name: b.name || S.me.name };
  const ref = dayRef(b.roomId, b.date);
  const moved = old && (old.roomId !== b.roomId || old.date !== b.date);
  const oldRef = moved ? dayRef(old.roomId, old.date) : null;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const oldSnap = oldRef ? await tx.get(oldRef) : null;
    const list = snap.exists() ? snap.data().bookings || [] : [];
    const clash = conflicts(list, entry);
    if (clash.length) throw new Error(`Rommet er opptatt ${fmtSpan(clash[0])} (${clash[0].name}).`);
    if (oldSnap?.exists()) {
      const rest = (oldSnap.data().bookings || []).filter((x) => x.id !== entry.id);
      if (rest.length) tx.set(oldRef, dayDoc(old.roomId, old.date, rest)); else tx.delete(oldRef);
    }
    tx.set(ref, dayDoc(b.roomId, b.date, [...list.filter((x) => x.id !== entry.id), entry]));
  });
  return entry;
}
export async function cancelRoomBooking(roomId, date, id) {
  const ref = dayRef(roomId, date);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const rest = (snap.data().bookings || []).filter((x) => x.id !== id);
    if (rest.length) tx.set(ref, dayDoc(roomId, date, rest)); else tx.delete(ref);
  });
}

// ---------- desks ----------
const slotRef = (deskId, date) => doc(deskSlotsCol, slotId(deskId, date));
const slotDoc = (deskId, date, data) => ({ deskId, date, ...data, by: S.me.uid, updatedAt: serverTimestamp() });
const FREE = { status: "free" };

// Book a free desk for myself. wasFree: the owner had released the day, so cancelling makes it free again.
export function bookDesk(desk, date) {
  const wasFree = S.slots.get(slotId(desk.id, date))?.status === "free";
  return setDoc(slotRef(desk.id, date), slotDoc(desk.id, date, { status: "booked", uid: S.me.uid, name: S.me.name, ...(wasFree ? { wasFree } : {}) }));
}
// My own booking. Without wasFree it is simply gone, and the desk is the owner's on their fixed days and otherwise free.
export const cancelDesk = (desk, date) => (S.slots.get(slotId(desk.id, date))?.wasFree
  ? setDoc(slotRef(desk.id, date), slotDoc(desk.id, date, FREE))
  : deleteDoc(slotRef(desk.id, date)));
// Owner: let others book the desk on one of the fixed days, or take it back (only if nobody has booked it).
export const releaseDesk = (desk, date) => setDoc(slotRef(desk.id, date), slotDoc(desk.id, date, FREE));
export const reclaimDesk = (desk, date) => deleteDoc(slotRef(desk.id, date));

// Owner: "yes, I am coming". Kept on my own profile; days that have passed are dropped along the way.
const confirmedDays = () => S.users.find((u) => u.id === S.me.uid)?.confirmed || [];
export const isConfirmed = (deskId, date) => confirmedDays().includes(slotId(deskId, date));
export const confirmDay = (deskId, date) => setDoc(doc(usersCol, S.me.uid),
  { confirmed: [...confirmedDays().filter((id) => id.slice(-10) >= today()), slotId(deskId, date)] }, { merge: true });

// ---------- admin ----------
const nextOrder = (list) => (list.length ? Math.max(...list.map((x) => x.order ?? 0)) + 1 : 0);
export const addRoom = (data) => setDoc(doc(roomsCol, newId()), { ...data, order: nextOrder(S.rooms) });
export const updateRoom = (id, data) => updateDoc(doc(roomsCol, id), data);
export function deleteRoom(room) {
  const b = writeBatch(db);
  b.delete(doc(roomsCol, room.id));
  S.desks.filter((d) => d.roomId === room.id).forEach((d) => b.delete(doc(desksCol, d.id)));
  return b.commit();
}
export const addDesk = (roomId, name) =>
  setDoc(doc(desksCol, newId()), { roomId, name, ownerUid: null, order: nextOrder(S.desks.filter((d) => d.roomId === roomId)) });
export const updateDesk = (id, data) => updateDoc(doc(desksCol, id), data);
// Bookings on a desk from today on
export const bookingsOn = (deskId) => [...S.slots.values()].filter((s) => s.deskId === deskId && s.status === "booked");
// Give a desk a new owner (or none). Bookings stand, but nothing the old owner chose carries over: not the fixed days,
// not the released days, and not that a booked day was released (wasFree), so a cancelled day goes to the new owner.
export function changeOwner(desk, ownerUid) {
  const b = writeBatch(db);
  b.update(doc(desksCol, desk.id), { ownerUid, ownerDays: ALL_DAYS });
  S.slots.forEach((s) => {
    if (s.deskId !== desk.id) return;
    if (s.status === "free") b.delete(slotRef(desk.id, s.date));
    else if (s.wasFree) b.update(slotRef(desk.id, s.date), { wasFree: false });
  });
  return b.commit();
}
export const deleteDesk = (desk) => deleteDoc(doc(desksCol, desk.id));
export const setGuestDays = (guestDays) => setDoc(doc(settingsCol, "app"), { guestDays }, { merge: true });
export const setAdmin = (uid, admin) => updateDoc(doc(usersCol, uid), { admin });
