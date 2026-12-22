// Pure booking logic: dates, times, overlaps and the state of a desk on a day. No DOM, no Firebase.

// ---------- dates (always "YYYY-MM-DD" strings in local time; they sort and compare as text) ----------
const pad = (n) => String(n).padStart(2, "0");
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => isoDate(new Date());
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
export const isWeekend = (s) => [0, 6].includes(parseDate(s).getDay());
// The first workday on or after s (dir 1) / on or before s (dir -1)
export function workday(s, dir = 1) {
  while (isWeekend(s)) s = addDays(s, dir);
  return s;
}
export const stepWorkday = (s, dir) => workday(addDays(s, dir), dir);
export function workdays(from, n) {
  const out = [];
  for (let d = workday(from); out.length < n; d = stepWorkday(d, 1)) out.push(d);
  return out;
}
// The days an owner is asked about on opening the app: today (if a workday) and the next workday, so Monday on a Friday
export const askDays = (now = today()) => [...(isWeekend(now) ? [] : [now]), stepWorkday(now, 1)];
// ISO week number (weeks start on Monday; week 1 holds the first Thursday of the year)
export function isoWeek(s) {
  const d = parseDate(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));   // the Thursday of this week
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}
export const weekStart = (s) => addDays(s, -((parseDate(s).getDay() + 6) % 7));   // the Monday of the week
export const weekDays = (s) => workdays(weekStart(s), 5);   // Monday–Friday
// "Uke 51 · 14.–18. des." (both months when the week crosses into a new one)
export function fmtWeek(s) {
  const days = weekDays(s), a = days[0], b = days[4];
  const f = (d) => parseDate(d).toLocaleDateString("nb-NO", { day: "numeric", month: "short" });
  return `Uke ${isoWeek(s)} · ${monthOf(a) === monthOf(b) ? Number(a.slice(8)) + "." : f(a)}–${f(b)}`;
}
// Months are "YYYY-MM" strings
export const monthOf = (s) => s.slice(0, 7);
export const addMonths = (month, n) => { const d = parseDate(month + "-01"); d.setMonth(d.getMonth() + n); return monthOf(isoDate(d)); };
// The weeks of a month, Monday first: arrays of 7 dates, null where the day belongs to another month
export function monthWeeks(month) {
  const first = month + "-01", weeks = [];
  for (let d = addDays(first, -((parseDate(first).getDay() + 6) % 7)); monthOf(d) <= month; d = addDays(d, 7)) {
    weeks.push([0, 1, 2, 3, 4, 5, 6].map((i) => addDays(d, i)).map((x) => (monthOf(x) === month ? x : null)));
  }
  return weeks;
}
export const fmtMonth = (month) => parseDate(month + "-01").toLocaleDateString("nb-NO", { month: "long", year: "numeric" });
export const fmtDate = (s) => parseDate(s).toLocaleDateString("nb-NO", { weekday: "long", day: "numeric", month: "long" });
export const fmtShort = (s) => parseDate(s).toLocaleDateString("nb-NO", { weekday: "short", day: "numeric", month: "short" });
export function fmtRelative(s, now = today()) {
  if (s === now) return "i dag";
  if (s === addDays(now, 1)) return "i morgen";
  return fmtShort(s);
}

// ---------- times (minutes after midnight) ----------
export const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const fromMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const DAY_START = 7 * 60;    // the timeline and the start-time list cover 07:00–19:00
export const DAY_END = 19 * 60;
export const STEP = 15;             // bookings start on a quarter of an hour
export const fmtSpan = (b) => `${fromMin(b.start)}–${fromMin(b.end)}`;
export function fmtDuration(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return [h ? `${h} t` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
}

// ---------- meeting rooms ----------
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
// Bookings in `list` that collide with `cand` (cand.id is ignored, so editing a booking does not clash with itself)
export const conflicts = (list, cand) => (list || []).filter((b) => b.id !== cand.id && overlaps(b, cand));
export function validBooking(b) {
  if (!(Number.isInteger(b.start) && Number.isInteger(b.end))) return "Ugyldig tidspunkt.";
  if (b.end <= b.start) return "Sluttid må være etter starttid.";
  if (b.start < 0 || b.end > 24 * 60) return "Ugyldig tidspunkt.";
  return "";
}
export const roomDayId = (roomId, date) => `${roomId}_${date}`;

// ---------- desks (booked by the whole day) ----------
export const slotId = (deskId, date) => `${deskId}_${date}`;

// The owner's fixed weekdays: 1 = Monday … 5 = Friday. Until they have chosen, every workday is theirs.
export const ALL_DAYS = [1, 2, 3, 4, 5];
export const DAY_NAMES = ["", "man.", "tir.", "ons.", "tor.", "fre."];
export const ownerDays = (desk) => desk.ownerDays || ALL_DAYS;
export const isOwnerDay = (desk, date) => !!desk.ownerUid && ownerDays(desk).includes(parseDate(date).getDay());
// Others can book an owned desk from `days` calendar days before; the owner, and desks without an owner, have no limit.
// An admin sets the number (settings/app.guestDays). Also enforced in firestore.rules (isOpenForOthers).
export const GUEST_DAYS = 7;       // until an admin has chosen
export const GUEST_DAYS_MAX = 365;
export const opensForOthers = (date, days = GUEST_DAYS) => addDays(date, -days);
export const tooEarly = (desk, uid, date, now = today(), days = GUEST_DAYS) =>
  !!desk.ownerUid && desk.ownerUid !== uid && now < opensForOthers(date, days);
export const guestDaysText = (days) => (days === 0 ? "samme dag" : days === 1 ? "fra dagen før" : days === 7 ? "fra en uke før" : `fra ${days} dager før`);

// State of one desk on one day as seen by `uid`.
//   slot: the deskSlots document or undefined. status "booked" (uid sits there) or "free" (the owner has released it).
//   No document: on the owner's fixed days the owner sits there without booking, otherwise the desk is free.
// kind: "free" | "mine" (I sit there) | "taken" (someone else booked it) | "owner" (the owner's, not released)
export function slotState(desk, slot, uid, date) {
  if (slot?.status === "booked") return { kind: slot.uid === uid ? "mine" : "taken", uid: slot.uid, name: slot.name || "" };
  const fixed = isOwnerDay(desk, date);
  if (slot?.status === "free" || !fixed) return { kind: "free", released: fixed };
  if (desk.ownerUid === uid) return { kind: "mine", owner: true };
  return { kind: "owner", uid: desk.ownerUid };
}

// What the viewer can do with a desk on a day: { action, label }; action null = nothing.
export function deskAction(desk, st, uid, date, now = today(), guestDays = GUEST_DAYS) {
  if (date < now) return { action: null, label: "Dagen er passert" };
  const k = st.kind;
  if (desk.ownerUid && desk.ownerUid === uid) {
    const fixed = isOwnerDay(desk, date);
    if (k === "mine") return fixed ? { action: "release", label: "Jeg kommer ikke – gi plassen til en kollega" } : { action: "cancel", label: "Jeg kommer ikke likevel" };
    if (k === "free") return fixed ? { action: "reclaim", label: "Jeg kommer likevel" } : { action: "book", label: "Bli med – book plassen" };
    return { action: null, label: `Opptatt (${st.name || "booket"})` };   // a booking stands, also for the owner
  }
  if (k === "free" && tooEarly(desk, uid, date, now, guestDays)) {
    return { action: null, label: `Kan bookes fra ${fmtRelative(opensForOthers(date, guestDays), now)}` };
  }
  if (k === "free") return { action: "book", label: "Bli med – book plassen" };
  if (k === "mine") return { action: "cancel", label: "Jeg kommer ikke likevel" };
  if (k === "owner") return { action: null, label: "Opptatt" };
  return { action: null, label: `Opptatt (${st.name || "booket"})` };
}
