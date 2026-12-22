// Shared UI state (active tab, chosen day), the single redraw entry point and the toast.
import { $ } from "./util.js";
import { today, workday } from "./logic.js";

const TABS = ["rooms", "desks", "mine", "admin"];
export const ui = {
  tab: [localStorage.getItem("tab"), "desks"].find((t) => TABS.includes(t)),
  date: workday(today()),   // the day shown in Møterom; Pulter shows its week (see deskDate)
};

// The chosen day in Pulter, which only has workdays: a weekend chosen in Møterom counts as the Monday after.
export const deskDate = () => workday(ui.date);

let renderer = () => {};
export const setRenderer = (fn) => { renderer = fn; };
export function render() { renderer(); }

export function setTab(t) {
  ui.tab = t;
  localStorage.setItem("tab", t);
  window.scrollTo(0, 0);
  render();
}
export function setDate(d) {
  ui.date = d < today() ? today() : d;
  render();
}
// Choose a day (and so a week) in Pulter: never before today
export const setDeskDate = (d) => { const now = workday(today()); setDate(d < now ? now : d); };

// Don't rebuild the page under someone who is typing in it, or dragging a desk on the floor plan.
let pendingRender = false;
let dragging = false;
export function setDragging(v) {
  dragging = v;
  if (!v && pendingRender) { pendingRender = false; setTimeout(render, 0); }
}
export function safeRender() {
  if (dragging) { pendingRender = true; return; }
  const a = document.activeElement;
  if (a && $("main").contains(a) && (a.tagName === "INPUT" && a.type !== "checkbox" || a.tagName === "TEXTAREA")) { pendingRender = true; return; }
  render();
}
document.addEventListener("focusout", () => { if (pendingRender) { pendingRender = false; setTimeout(render, 50); } });

let toastEl = null;
export function toast(msg, ms = 2600) {
  toastEl?.remove();
  const t = toastEl = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
// Writes that fail (no access, or the slot was taken by someone else first) end up here.
export const failed = (what) => (e) => { console.error(e); alert(`${what}: ${e?.code === "permission-denied" ? "ikke tillatt (noen kom deg i forkjøpet?)" : (e?.message || e)}`); };
