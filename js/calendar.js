// The month calendar in Møterom (choose a day) and Pulter (choose a week). It is shown and hidden with the
// title in the date bar; that choice is shared by every view and remembered in localStorage.
import { today, workday, addDays, weekStart, isoWeek, monthOf, addMonths, monthWeeks, fmtMonth, fmtDate, fmtWeek } from "./logic.js";
import { ui, render, setDate, setDeskDate, deskDate } from "./ui.js";

// open: until the user has chosen, shown on wide screens and hidden on phones.
// month: the month shown. It follows the chosen day (monthFor), but can be browsed without changing the day.
const view = { open: localStorage.getItem("calOpen") ? localStorage.getItem("calOpen") === "1" : matchMedia("(min-width:700px)").matches, month: "", monthFor: "" };

export const calendarOpen = () => view.open;
export function toggleCalendar() {
  view.open = !view.open;
  localStorage.setItem("calOpen", view.open ? "1" : "0");
  view.monthFor = "";   // back to the month of the chosen day
  render();
}
// The calendar (when shown) and the content it controls
export const withCalendar = (cal, body) => `<div class="split${cal ? " has" : ""}">${cal ? `<aside>${cal}</aside>` : ""}<div>${body}</div></div>`;

function card(date, label, grid) {
  if (view.monthFor !== date) { view.month = monthOf(date); view.monthFor = date; }
  if (!view.open) return "";
  return `<section class="month" aria-label="${label}">
      <div class="month-h">
        <b><span class="cap1">${fmtMonth(view.month)}</span></b>
        <button type="button" data-act="mstep" data-n="-1" ${view.month <= monthOf(today()) ? "disabled" : ""} aria-label="Forrige måned">‹</button>
        <button type="button" data-act="mstep" data-n="1" aria-label="Neste måned">›</button>
      </div>
      ${grid()}
    </section>`;
}
const WEEKDAYS = ["ma", "ti", "on", "to", "fr", "lø", "sø"].map((w) => `<span class="wd" aria-hidden="true">${w}</span>`).join("");

// Møterom. count(date) = number of bookings that day; days with bookings get a dot. Past days are never loaded, so they have none.
export function dayCalendar(label, count) {
  const now = today();
  const day = (d) => {
    if (!d) return "<span></span>";
    const n = count(d);
    const cls = ["mday", d === ui.date && "on", d === now && "today", n && "has"].filter(Boolean).join(" ");
    return `<button type="button" class="${cls}" data-act="mday" data-date="${d}" ${d < now ? "disabled" : ""} aria-pressed="${d === ui.date}"
      aria-label="${fmtDate(d)}${d < now ? "" : n ? `, ${n} ${n === 1 ? "booking" : "bookinger"}` : ", ingen bookinger"}">${Number(d.slice(8))}</button>`;
  };
  return card(ui.date, label, () => `<div class="mgrid">${WEEKDAYS}${monthWeeks(view.month).flat().map(day).join("")}</div>`);
}

// Pulter: every row is a week to choose, with its week number. count(date) = desks in use that day; those days get a dot.
export function weekCalendar(label, count) {
  const now = today(), chosen = weekStart(deskDate()), first = weekStart(workday(now));
  const row = (week) => {
    const mon = weekStart(week.find(Boolean));
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(mon, i));
    const total = days.reduce((sum, d) => sum + (count(d) ? 1 : 0), 0);
    return `<button type="button" class="mweek${mon === chosen ? " on" : ""}" data-act="mweek" data-date="${mon}" ${mon < first ? "disabled" : ""}
      aria-pressed="${mon === chosen}" aria-label="${fmtWeek(mon)}${total ? `, dager med opptatte pulter: ${total}` : ""}"><span class="wno">${isoWeek(mon)}</span>${days.map((d) =>
        `<span class="${[d === now && "today", monthOf(d) !== view.month && "other", count(d) && "has"].filter(Boolean).join(" ")}">${Number(d.slice(8))}</span>`).join("")}</button>`;
  };
  return card(deskDate(), label, () => `<div class="mweeks">
        <div class="mwhead"><span class="wd">uke</span>${WEEKDAYS}</div>
        ${monthWeeks(view.month).map(row).join("")}
      </div>`);
}

// Clicks in the calendar. Returns true when handled.
export function calendarClick(act, el) {
  if (act === "mstep") { view.month = addMonths(view.month, Number(el.dataset.n)); render(); return true; }
  if (act === "mday") { view.monthFor = ""; setDate(el.dataset.date); return true; }
  if (act === "mweek") {
    const mon = el.dataset.date, now = workday(today());
    if (mon === weekStart(deskDate())) return true;
    view.monthFor = mon < now ? now : mon;   // a week in two months: stay in the month it was chosen from
    setDeskDate(mon);
    return true;
  }
  return false;
}
