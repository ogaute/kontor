// Møterom: a month calendar with a dot on the days the chosen room has bookings, the chosen day as a vertical
// calendar, and the booking dialog.
// The chosen room is remembered in localStorage.
import { $, esc } from "./util.js";
import { DAY_START, DAY_END, STEP, today, fromMin, fmtSpan, fmtDuration, fmtDate, conflicts, validBooking } from "./logic.js";
import { S, meetingRooms, roomBookings, roomById, saveRoomBooking, cancelRoomBooking } from "./store.js";
import { ui, toast, render } from "./ui.js";
import { dayCalendar, withCalendar } from "./calendar.js";

const SPAN = DAY_END - DAY_START;
const pct = (m) => ((Math.min(Math.max(m, DAY_START), DAY_END) - DAY_START) / SPAN) * 100;

const view = { room: localStorage.getItem("roomOne") || "" };
const nowMinute = () => {
  const now = new Date();
  return ui.date === today() ? now.getHours() * 60 + now.getMinutes() : -1;
};
const blockTitle = (b) => esc(fmtSpan(b) + " " + (b.title || "") + " – " + b.name);
const blockAct = (b) => (b.uid === S.me.uid || S.me.admin ? "edit" : "info");

export function renderRooms() {
  const rooms = meetingRooms();
  if (!rooms.length) {
    return `<div class="empty">Ingen møterom ennå.${S.me.admin ? " Legg dem til under Admin." : " En administrator må legge dem til."}</div>`;
  }
  const room = rooms.find((r) => r.id === view.room) || rooms[0];
  const list = roomBookings(room.id, ui.date);
  const nowMin = nowMinute();
  const top = (m) => pct(m);
  const hours = [];
  for (let h = DAY_START / 60; h < DAY_END / 60; h++) hours.push(`<i class="vhour" style="top:${top(h * 60)}%"><span>${String(h).padStart(2, "0")}:00</span></i>`);
  const blocks = list.map((b) => `<button class="vblk${b.uid === S.me.uid ? " mine" : ""}" data-act="${blockAct(b)}" data-room="${room.id}" data-id="${esc(b.id)}"
      style="top:${top(b.start)}%;height:${top(b.end) - top(b.start)}%" title="${blockTitle(b)}">
      <b>${esc(b.title || "Opptatt")}</b> <span>${fmtSpan(b)} · ${esc(b.uid === S.me.uid ? "Deg" : b.name)}</span></button>`).join("");
  return `<div class="bar"><div class="roompick" role="radiogroup" aria-label="Velg rom">
      ${rooms.map((r) => `<button type="button" class="${r.id === room.id ? "on" : ""}" data-act="rone" data-room="${r.id}" aria-pressed="${r.id === room.id}">${esc(r.name)}</button>`).join("")}
    </div>
      <button class="primary sm" data-act="book" data-room="${room.id}">Book</button></div>
    ${withCalendar(dayCalendar(`Kalender for ${esc(room.name)}`, (d) => roomBookings(room.id, d).length), `<section class="card">
      ${room.capacity ? `<div class="card-h muted">${esc(room.name)} har plass til ${esc(room.capacity)}</div>` : ""}
      <div class="vday" data-act="tlv" data-room="${room.id}" style="--h:${SPAN / 60}" title="Trykk for å booke fra dette tidspunktet">
        ${hours.join("")}${blocks}${nowMin >= DAY_START && nowMin <= DAY_END ? `<i class="vnow" style="top:${top(nowMin)}%"></i>` : ""}
      </div>
    </section>`)}`;
}

// Clicks in the Møterom tab that are not about the dialog. Returns true when handled.
export function roomsClick(act, el, e) {
  if (act === "rone") {
    view.room = el.dataset.room;
    localStorage.setItem("roomOne", view.room);
    render();
    return true;
  }
  if (act === "tlv") {   // a tap on the empty timeline: book from that time (rounded down to 15 minutes)
    const r = el.getBoundingClientRect();
    const m = DAY_START + ((e.clientY - r.top) / r.height) * SPAN;
    openBooking(el.dataset.room, Math.max(DAY_START, Math.min(Math.floor(m / STEP) * STEP, DAY_END - STEP)));
    return true;
  }
  return false;
}

// ---------- booking dialog ----------
const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480];
let editing = null;   // the booking being changed: { id, roomId, date, uid, name } or null for a new one

function fillSelect(sel, values, label, chosen) {
  if (!values.includes(chosen)) values = [...values, chosen].sort((a, b) => a - b);
  sel.innerHTML = values.map((v) => `<option value="${v}">${esc(label(v))}</option>`).join("");
  sel.value = String(chosen);
}
function candidate() {
  const start = Number($("bStart").value);
  return { id: editing?.id, roomId: $("bRoom").value, date: $("bDate").value, start, end: start + Number($("bDur").value),
    title: $("bTitle").value.trim() };
}
// Live feedback while choosing: which rooms are busy at that time, and whether the chosen one is.
export function refreshBookDialog() {
  if (!$("bookDlg").open) return;
  const c = candidate();
  [...$("bRoom").options].forEach((o) => {
    const room = roomById(o.value);
    const busy = conflicts(roomBookings(o.value, c.date), { ...c, roomId: o.value }).length > 0;
    o.textContent = (room?.name || "?") + (room?.capacity ? ` (${room.capacity})` : "") + (busy ? " – opptatt" : "");
  });
  $("bEnd").textContent = `til ${fromMin(c.end)}${c.end > 24 * 60 ? " (over midnatt)" : ""}`;
  const clash = conflicts(roomBookings(c.roomId, c.date), c);
  const err = !c.date ? "Velg dato." : c.date < today() ? "Dagen er passert." : validBooking(c)
    || (clash.length ? `Opptatt ${fmtSpan(clash[0])} (${clash[0].name}${clash[0].title ? ": " + clash[0].title : ""}).` : "");
  $("bErr").textContent = err;
  $("bSave").disabled = !!err;
}

export function openBooking(roomId, start, id) {
  const b = id ? roomBookings(roomId, ui.date).find((x) => x.id === id) : null;
  editing = b ? { id: b.id, roomId, date: ui.date, uid: b.uid, name: b.name } : null;
  $("bookHead").textContent = b ? "Endre booking" : "Book møterom";
  $("bRoom").innerHTML = meetingRooms().map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join("");
  $("bRoom").value = roomId;
  $("bDate").min = today();
  $("bDate").value = ui.date;
  const starts = [];
  for (let m = DAY_START; m < DAY_END; m += STEP) starts.push(m);
  if (start == null) {   // the next free quarter of an hour today, else 09:00
    const now = new Date(), n = now.getHours() * 60 + now.getMinutes();
    start = ui.date === today() && n >= DAY_START - STEP ? Math.ceil(n / STEP) * STEP : 9 * 60;
    start = Math.min(start, DAY_END - STEP);
  }
  fillSelect($("bStart"), starts, fromMin, b ? b.start : start);
  fillSelect($("bDur"), DURATIONS, fmtDuration, b ? b.end - b.start : 60);
  $("bTitle").value = b?.title || "";
  $("bDelete").classList.toggle("hidden", !b);
  $("bSave").textContent = b ? "Lagre" : "Book";
  $("bookDlg").showModal();
  refreshBookDialog();
}

export function showInfo(roomId, id) {
  const b = roomBookings(roomId, ui.date).find((x) => x.id === id);
  if (b) toast(`${fmtSpan(b)} ${b.title ? b.title + " – " : ""}${b.name}`);
}

async function save(e) {
  e.preventDefault();
  if (!navigator.onLine) { $("bErr").textContent = "Du er frakoblet. Booking av møterom krever nett."; return; }
  const c = candidate();
  $("bSave").disabled = true;
  try {
    await saveRoomBooking({ ...c, uid: editing?.uid, name: editing?.name }, editing);
    $("bookDlg").close();
    toast(`${editing ? "Endret" : "Booket"}: ${roomById(c.roomId)?.name} ${fmtDate(c.date)} ${fmtSpan(c)}`);
  } catch (err) {
    console.error(err);
    $("bErr").textContent = err.code === "permission-denied" ? "Ikke tillatt." : (err.message || String(err));
    $("bSave").disabled = false;
  }
}
async function remove() {
  if (!editing || !confirm("Slette bookingen?")) return;
  try {
    await cancelRoomBooking(editing.roomId, editing.date, editing.id);
    $("bookDlg").close();
    toast("Bookingen er slettet");
  } catch (err) { $("bErr").textContent = err.message || String(err); }
}

export function initRooms() {
  ["bRoom", "bDate", "bStart", "bDur"].forEach((id) => $(id).addEventListener("change", refreshBookDialog));
  $("bookForm").addEventListener("submit", save);
  $("bDelete").addEventListener("click", remove);
  $("bCancel").addEventListener("click", () => $("bookDlg").close());
}
