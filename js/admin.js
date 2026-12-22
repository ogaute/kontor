// Admin, one page per function: meeting rooms, offices with their desks and owners, booking rules, and users.
// The chosen page is remembered in localStorage. Only shown to admins
// (the rules are what actually stop others).
import { esc } from "./util.js";
import { S, addRoom, updateRoom, deleteRoom, addDesk, updateDesk, deleteDesk, changeOwner, bookingsOn, userName, setAdmin, setGuestDays, roomById, deskById } from "./store.js";
import { GUEST_DAYS_MAX, guestDaysText, ownerDays, DAY_NAMES } from "./logic.js";
import { failed, render } from "./ui.js";

const ownerSelect = (desk) => `<select data-act="owner" data-id="${desk.id}" aria-label="Eier av ${esc(desk.name)}">
  <option value="">Ingen eier</option>
  ${S.users.map((u) => `<option value="${u.id}" ${u.id === desk.ownerUid ? "selected" : ""}>${esc(u.name)}</option>`).join("")}
</select>`;

const delBtn = (act, x) => `<button class="ico" data-act="${act}" data-id="${x.id}" aria-label="Slett ${esc(x.name)}" title="Slett">✕</button>`;
const del = (act, x) => `<td class="x">${delBtn(act, x)}</td>`;
const roomName = (r) => `<input type="text" value="${esc(r.name)}" data-act="rname" data-id="${r.id}" aria-label="Navn">`;

function roomsPage() {
  const rooms = S.rooms.filter((r) => r.type !== "office");
  return `<h2>Møterom</h2>
    ${rooms.length ? `<table class="adm"><thead><tr><th>Navn</th><th class="num">Plasser</th><th class="x"></th></tr></thead>
      <tbody>${rooms.map((r) => `<tr><td>${roomName(r)}</td>
        <td class="num"><input type="number" min="1" value="${esc(r.capacity ?? "")}" data-act="rcap" data-id="${r.id}" aria-label="Antall plasser i ${esc(r.name)}" placeholder="–"></td>
        ${del("rdel", r)}</tr>`).join("")}</tbody></table>` : ""}
    <form class="add" data-form="room" data-type="meeting"><input type="text" name="name" placeholder="Nytt møterom" aria-label="Nytt møterom" required>
      <input type="number" name="capacity" min="1" class="cap" placeholder="Plasser" aria-label="Plasser"><button>Legg til</button></form>`;
}

const daysCell = (d) => {
  const days = ownerDays(d);
  return !d.ownerUid ? "" : days.length === 5 ? "alle" : days.map((n) => DAY_NAMES[n]).join(" ") || "ingen";
};
function desksPage() {
  return `<h2>Kontorer og pulter</h2>
    ${S.rooms.filter((r) => r.type === "office").map((o) => `<section class="office">
      <div class="adm name">${roomName(o)}${delBtn("rdel", o)}</div>
      <table class="adm"><thead><tr><th>Pult</th><th>Eier</th><th class="wide">Faste dager</th><th class="x"></th></tr></thead>
        <tbody>${S.desks.filter((d) => d.roomId === o.id).map((d) => `<tr>
          <td class="desk"><input type="text" value="${esc(d.name)}" data-act="dname" data-id="${d.id}" aria-label="Navn på pult"></td>
          <td>${ownerSelect(d)}</td><td class="wide muted">${daysCell(d)}</td>${del("ddel", d)}</tr>`).join("")}</tbody></table>
      <form class="add" data-form="desk" data-room="${o.id}"><input type="text" name="name" placeholder="Ny pult i ${esc(o.name)}" aria-label="Ny pult i ${esc(o.name)}" required>
        <button>Legg til</button></form></section>`).join("")}
    <form class="add" data-form="room" data-type="office"><input type="text" name="name" placeholder="Nytt kontor" aria-label="Nytt kontor" required>
      <button>Legg til</button></form>
    <p class="hint">Eiere må ha logget inn minst én gang, og velger faste dager selv under Mine. Pultene plasseres på kartet under Hvem kommer → Kart → Rediger plassering.</p>`;
}

const rulesPage = () => `<h2>Booking av pulter med eier</h2>
    <label class="setting">Andre kan booke
      <input type="number" id="guestDays" data-act="guestdays" min="0" max="${GUEST_DAYS_MAX}" step="1" inputmode="numeric" value="${S.guestDays}"> dager i forveien</label>
    <p class="hint">Nå: ${guestDaysText(S.guestDays)}. 0 betyr bare samme dag. Helgedager teller med, så med 1 dag åpner mandag først på søndag.
      Eieren selv, og pulter uten eier, har ingen grense. Bookinger som allerede er gjort, blir stående.</p>`;

const usersPage = () => `<h2>Brukere</h2>
    <table class="adm"><thead><tr><th>Navn</th><th>Pult</th><th class="x">Admin</th></tr></thead>
      <tbody>${S.users.map((u) => `<tr><td class="txt">${esc(u.name)} <span class="sub">${esc(u.email)}</span></td>
        <td class="muted">${esc(S.desks.filter((d) => d.ownerUid === u.id).map((d) => d.name).join(", "))}</td>
        <td class="x"><label><input type="checkbox" data-act="admin" data-id="${u.id}" ${u.admin ? "checked" : ""} aria-label="${esc(u.name)} er administrator"></label></td></tr>`).join("")}</tbody></table>
    <p class="hint">Alle som har logget inn minst én gang.</p>`;

const PAGES = { rooms: ["Møterom", roomsPage], desks: ["Kontorer", desksPage], rules: ["Regler", rulesPage], users: ["Brukere", usersPage] };
let page = localStorage.getItem("adminPage");
if (!Object.hasOwn(PAGES, page)) page = "rooms";

export function renderAdmin() {
  if (!S.me.admin) return `<div class="empty">Bare for administratorer.</div>`;
  return `<div class="admin"><nav aria-label="Admin">${Object.entries(PAGES).map(([id, [label]]) =>
    `<button type="button" class="${id === page ? "on" : ""}" data-act="apage" data-page="${id}" ${id === page ? 'aria-current="page"' : ""}>${label}</button>`).join("")}</nav>
    <div>${PAGES[page][1]()}</div></div>`;
}

export function adminClick(act, el) {
  if (act === "apage") {
    page = el.dataset.page;
    localStorage.setItem("adminPage", page);
    window.scrollTo(0, 0);
    render();
    return true;
  }
  if (act === "rdel") {
    const r = roomById(el.dataset.id);
    const n = S.desks.filter((d) => d.roomId === r.id).length;
    if (confirm(`Slette ${r.name}${n ? ` og ${n} pulter` : ""}? Eksisterende bookinger blir liggende, men vises ikke.`)) deleteRoom(r).catch(failed("Kunne ikke slette"));
    return true;
  }
  if (act === "ddel") {
    const d = deskById(el.dataset.id);
    if (confirm(`Slette ${d.name}?`)) deleteDesk(d).catch(failed("Kunne ikke slette"));
    return true;
  }
  return false;
}
// The dropdown saves at once, so ask first, unless nobody is affected (no owner and no bookings)
function confirmOwner(desk, uid) {
  const n = bookingsOn(desk.id).length;
  if (!desk.ownerUid && !n) return true;
  const what = !uid ? `Fjerne ${userName(desk.ownerUid)} som eier av ${desk.name}?`
    : desk.ownerUid ? `Bytte eier av ${desk.name} fra ${userName(desk.ownerUid)} til ${userName(uid)}?`
      : `Gjøre ${userName(uid)} til eier av ${desk.name}?`;
  return confirm(what + (n ? ` ${n} ${n === 1 ? "booking" : "bookinger"} blir stående.` : "")
    + (desk.ownerUid ? " Faste dager og frigitte dager nullstilles." : ""));
}
export function adminChange(act, el) {
  const id = el.dataset.id, v = el.value.trim();
  const fail = failed("Kunne ikke lagre");
  switch (act) {
    case "rname": if (v) updateRoom(id, { name: v }).catch(fail); return true;
    case "rcap": updateRoom(id, { capacity: v ? Number(v) : null }).catch(fail); return true;
    case "dname": if (v) updateDesk(id, { name: v }).catch(fail); return true;
    case "owner": {
      const desk = deskById(id);
      if (confirmOwner(desk, v)) changeOwner(desk, v || null).catch(fail);
      else el.value = desk.ownerUid || "";
      return true;
    }
    case "guestdays": {
      const n = Number(v);
      if (v !== "" && Number.isInteger(n) && n >= 0 && n <= GUEST_DAYS_MAX) setGuestDays(n).catch(fail);
      else { el.value = S.guestDays; alert(`Skriv et helt tall fra 0 til ${GUEST_DAYS_MAX}.`); }
      return true;
    }
    case "admin":
      if (id === S.me.uid && !el.checked && !confirm("Fjerne din egen admin-tilgang?")) { el.checked = true; return true; }
      setAdmin(id, el.checked).catch(fail);
      return true;
  }
  return false;
}
export function adminSubmit(form) {
  const name = form.elements.name.value.trim();
  if (!name) return;
  const fail = failed("Kunne ikke legge til");
  if (form.dataset.form === "room") {
    const cap = form.elements.capacity?.value;
    addRoom({ name, type: form.dataset.type, ...(cap ? { capacity: Number(cap) } : {}) }).catch(fail);
  } else addDesk(form.dataset.room, name).catch(fail);
  form.reset();
  document.activeElement?.blur();   // the page is not redrawn while a field has focus, so the new row would not show
}
