// Hvem kommer (the desks tab): desks are booked by the whole day. Two views of them, and the desk dialog
// (book, cancel, or, for the owner, release / take back).
import { $, esc } from "./util.js";
import { fmtDate, fmtShort, deskAction, weekDays, today, ownerDays, DAY_NAMES, tooEarly, guestDaysText } from "./logic.js";
import { S, officeRooms, deskById, userName, stateOf, desksInUse, bookDesk, cancelDesk, releaseDesk, reclaimDesk } from "./store.js";
import { deskDate, toast, failed, render } from "./ui.js";
import { weekCalendar, withCalendar } from "./calendar.js";
import { renderPlan, planClick } from "./plan.js";

export const first = (name) => String(name || "").split(" ")[0];
// Text on a desk chip
export function chipText(st, desk) {
  switch (st.kind) {
    case "free": return "Ledig";
    case "mine": return first(S.me.name);
    case "taken": return first(st.name);
    default: return first(userName(desk.ownerUid));
  }
}
// CSS class(es) for a desk on a day. "later" = free, but others cannot book the owner's desk yet (see opensForOthers)
export const stateClass = (st, desk, date) => st.kind + (st.kind === "free" && tooEarly(desk, S.me.uid, date, today(), S.guestDays) ? " later" : "");
// Explains the red dot on my own places (CSS on .mine) and, when the page shows any, the desks that are not open yet
export const notes = (html) => `<p class="footnote"><span><i class="dot"></i>Dine plasser</span>${/free later/.test(html)
  ? `<span><i class="sw free later"></i>Ledig, men har en eier: kan bookes ${guestDaysText(S.guestDays)}</span>` : ""}</p>`;
export const chip = (st, desk, date) =>
  `<span class="chip ${stateClass(st, desk, date)}">${esc(chipText(st, desk))}</span>`;

// Two views, remembered in localStorage, like Møterom:
//   "one" = one office as a grid: a column per desk, Monday–Friday of the chosen week going downward
//   "plan" = one office as a floor plan, coloured by status on the chosen day (plan.js)
const MODES = [["one", "Uke"], ["plan", "Kart"]];
const view = {
  mode: MODES.some(([m]) => m === localStorage.getItem("deskView")) ? localStorage.getItem("deskView") : "one",
  office: localStorage.getItem("deskOffice") || "",
};

export function renderDesks() {
  const rooms = officeRooms();
  const desks = S.desks.filter((d) => rooms.some((r) => r.id === d.roomId));
  if (!desks.length) {
    return `<div class="empty">Ingen plasser å bli med på ennå.${S.me.admin ? " Legg til et kontor og pulter under Admin." : " En administrator må legge dem til."}</div>`;
  }
  const seg = `<div class="seg viewseg" role="radiogroup" aria-label="Visning">
    ${MODES.map(([m, label]) =>
      `<button type="button" class="${view.mode === m ? "on" : ""}" data-act="dview" data-mode="${m}" aria-pressed="${view.mode === m}">${label}</button>`).join("")}
  </div>`;
  const { room, html } = officePicker(rooms, desks);
  const cols = desks.filter((d) => d.roomId === room.id);
  return `<div class="bar">${html}${seg}</div>` + withCalendar(weekCalendar(`Velg uke for ${esc(room.name)}`, (d) => desksInUse(room.id, d)),
    view.mode === "plan" ? renderPlan(room, cols) : renderOne(room, cols));
}

// Buttons to choose the office: the chosen one, else the one with my desk, else the first
function officePicker(rooms, desks) {
  const withDesks = rooms.filter((r) => desks.some((d) => d.roomId === r.id));
  const mine = desks.find((d) => d.ownerUid === S.me.uid);
  const room = withDesks.find((r) => r.id === view.office) || withDesks.find((r) => r.id === mine?.roomId) || withDesks[0];
  return { room, html: `<div class="roompick" role="radiogroup" aria-label="Velg kontor">
      ${withDesks.map((r) => `<button type="button" class="${r.id === room.id ? "on" : ""}" data-act="doffice" data-room="${r.id}" aria-pressed="${r.id === room.id}">${esc(r.name)}</button>`).join("")}
    </div>` };
}

// ---------- one office, one week going downward ----------
// "fast tir., tor." – only when the owner does not have every day
const daysText = (desk) => {
  const days = ownerDays(desk);
  return days.length === 5 ? "" : days.length ? ` (fast ${days.map((d) => DAY_NAMES[d]).join(", ")})` : " (ingen faste dager)";
};
// "man. 14.": the month is in the date bar
const dayText = (d) => fmtShort(d).split(" ").slice(0, 2).join(" ");
function renderOne(room, cols) {
  const now = today();
  const body = weekDays(deskDate()).map((d) => {
    const past = d < now;   // past days are never loaded, so their state is unknown
    return `<tr class="${past ? "past" : d === now ? "now" : ""}">
      <th class="day"><span class="cap1">${d === now ? "I dag" : esc(dayText(d))}</span></th>
      ${cols.map((desk) => past ? "<td>–</td>" : `<td><button type="button" class="cell" data-act="deskday" data-desk="${desk.id}" data-date="${d}"
        title="${esc(desk.name)}${stateOf(desk, d).kind === "mine" ? " – din plass" : ""}">${chip(stateOf(desk, d), desk, d)}</button></td>`).join("")}
    </tr>`;
  }).join("");
  return `<section class="card">
      <div class="gridwrap"><table class="ogrid" aria-label="${esc(room.name)}">
        <thead><tr><th></th>${cols.map((desk) => `<th><button type="button" class="link colname" data-act="desk" data-desk="${desk.id}">${esc(desk.name)}</button>
          <span class="sub">${esc(desk.ownerUid ? (desk.ownerUid === S.me.uid ? "Din" : userName(desk.ownerUid).split(" ")[0]) : "Fri")}</span></th>`).join("")}</tr></thead>
        <tbody>${body}</tbody>
      </table></div>
      <div class="keys">${notes(body)}</div>
    </section>`;
}

// Clicks in the Hvem kommer tab. Returns true when handled.
export function desksClick(act, el) {
  if (act === "dview") { view.mode = el.dataset.mode; localStorage.setItem("deskView", view.mode); render(); return true; }
  if (act === "doffice") { view.office = el.dataset.room; localStorage.setItem("deskOffice", view.office); render(); return true; }
  if (act === "desk") { openDesk(el.dataset.desk); return true; }
  if (act === "deskday") { openDesk(el.dataset.desk, el.dataset.date); return true; }
  if (planClick(act, el)) return true;
  return false;
}

// ---------- dialog ----------
let current = null;   // { deskId, date }
const STATE_TEXT = (st, desk) => ({ free: st.released ? "Ledig (frigitt av eieren)" : "Ledig", mine: st.owner ? "Du sitter her" : "Booket av deg",
  taken: `Booket av ${st.name}`, owner: `${userName(desk.ownerUid)} sitter her` }[st.kind]);

export function refreshDeskDialog() {
  if (!$("deskDlg").open || !current) return;
  const desk = deskById(current.deskId);
  if (!desk) { $("deskDlg").close(); return; }
  const owner = desk.ownerUid ? (desk.ownerUid === S.me.uid ? "Din pult" : `Eier: ${userName(desk.ownerUid)}`) + daysText(desk) : "Fri plass (ingen eier)";
  const st = stateOf(desk, current.date);
  $("dHead").textContent = desk.name;
  $("dSub").textContent = `${fmtDate(current.date)} · ${owner}`;
  $("dState").className = "chip " + st.kind;
  $("dState").textContent = STATE_TEXT(st, desk);
  const act = deskAction(desk, st, S.me.uid, current.date, today(), S.guestDays);
  $("dGo").textContent = act.label;
  $("dGo").disabled = !act.action;
  $("dGo").dataset.action = act.action || "";
}

export function openDesk(deskId, date = deskDate()) {
  if (!deskById(deskId)) return;
  current = { deskId, date };
  $("deskDlg").showModal();
  refreshDeskDialog();
}

function go(e) {
  e.preventDefault();
  const desk = deskById(current.deskId);
  const { date } = current;
  const run = {
    book: () => { bookDesk(desk, date).catch(failed("Kunne ikke booke")); return `Du er med! ${desk.name} er din ${fmtShort(date)}`; },
    cancel: () => { cancelDesk(desk, date).catch(failed("Kunne ikke avbestille")); return "Avbestilt – vi ses en annen dag"; },
    release: () => { releaseDesk(desk, date).catch(failed("Kunne ikke frigi")); return `${desk.name} er ledig for en kollega`; },
    reclaim: () => { reclaimDesk(desk, date).catch(failed("Kunne ikke ta tilbake")); return "Du er med! Plassen er din igjen"; },
  }[$("dGo").dataset.action];
  if (!run) return;
  $("deskDlg").close();
  toast(run());
}

export function initDesks() {
  $("deskForm").addEventListener("submit", go);
  $("dClose").addEventListener("click", () => $("deskDlg").close());
}
