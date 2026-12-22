// Kart: a simple floor plan per office. Each desk sits at its centre (x, y in % of the plan's width and height)
// and can be turned 90° (rot). The colour shows the desk's status on the chosen day.
// Admins switch on edit mode to drag desks into place, turn them and pick the shape of the room (planAspect).
import { esc } from "./util.js";
import { today, weekDays, fmtDate, parseDate } from "./logic.js";
import { S, stateOf, updateDesk, updateRoom } from "./store.js";
import { deskDate, setDate, render, setDragging, failed } from "./ui.js";
import { chipText, stateClass, notes } from "./desks.js";

// Room shapes: width / height of the plan
export const ASPECTS = [[1.6, "Bredt (16:10)"], [2, "Langt (2:1)"], [1.33, "4:3"], [1, "Kvadratisk"], [0.75, "Høyt (3:4)"]];
const edit = { on: false, sel: null };   // edit mode, and the desk chosen in it
const round = (v) => Math.round(v * 2) / 2;   // snap to half a percent
const clamp = (v) => Math.min(97, Math.max(3, v));
const placed = (d) => Number.isFinite(d.x) && Number.isFinite(d.y);

// Desks without a saved position get one in a simple grid, so a new office starts tidy.
function positions(desks) {
  let k = 0;
  return new Map(desks.map((d) => {
    if (placed(d)) return [d.id, { x: d.x, y: d.y, rot: d.rot || 0, placed: true }];
    const i = k++;
    return [d.id, { x: 14 + (i % 4) * 24, y: 16 + Math.floor(i / 4) * 24, rot: 0, placed: false }];
  }));
}

const LEGEND = [["free", "Ledig"], ["taken", "Opptatt"]];

// The plan shows one day: choose it among the workdays of the week in the date bar
function dayPicker() {
  const cur = deskDate(), now = today();
  return `<div class="seg dayseg" role="radiogroup" aria-label="Velg dag">
      ${weekDays(cur).map((d) => `<button type="button" class="${d === cur ? "on" : ""}" data-act="pday" data-date="${d}" ${d < now ? "disabled" : ""}
        aria-pressed="${d === cur}" aria-label="${fmtDate(d)}">${parseDate(d).toLocaleDateString("nb-NO", { weekday: "short" })} ${Number(d.slice(8))}.</button>`).join("")}
    </div>`;
}

export function renderPlan(room, desks) {
  const editing = edit.on && S.me.admin;
  const pos = positions(desks);
  const html = desks.map((d) => {
    const p = pos.get(d.id);
    const st = stateOf(d, deskDate());
    const cls = editing ? `edit${p.placed ? "" : " unplaced"}${edit.sel === d.id ? " sel" : ""}` : stateClass(st, d, deskDate());
    return `<button type="button" class="pdesk ${cls}${p.rot % 180 ? " rot" : ""}" ${editing ? "" : `data-act="desk"`} data-desk="${d.id}"
      style="left:${p.x}%;top:${p.y}%" title="${esc(d.name + (editing ? "" : ": " + chipText(st, d) + (st.kind === "mine" ? " – din plass" : "")))}">
      <b>${esc(d.name)}</b>${editing ? "" : `<span>${esc(chipText(st, d))}</span>`}</button>`;
  }).join("");
  const sel = editing && desks.find((d) => d.id === edit.sel);
  const aspect = room.planAspect || 1.6;
  const bar = editing ? `<div class="planbar">
      <label class="muted">Rommets form <select data-act="paspect" data-room="${room.id}">
        ${ASPECTS.map(([v, l]) => `<option value="${v}" ${v === aspect ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${sel ? `<button type="button" class="sm" data-act="prot" data-desk="${sel.id}">↻ Snu ${esc(sel.name)}</button>` : ""}
      <span class="spacer"></span>
      <button type="button" class="primary sm" data-act="pedit">Ferdig</button>
    </div>` : "";
  return `${editing ? "" : dayPicker()}<section class="card" aria-label="${esc(room.name)}">
      ${bar}
      <div class="plan${editing ? " editing" : ""}" style="--ar:${aspect}">${html}</div>
      ${editing
        ? `<p class="hint pad">Dra pultene dit de står. Trykk på en pult for å velge den, og snu den med ↻. Stiplede pulter er ikke plassert ennå.</p>`
        : `<div class="keys"><div class="legend">${LEGEND.map(([k, l]) => `<span><i class="sw ${k}"></i>${l}</span>`).join("")}</div>${notes(html)}</div>
          ${S.me.admin ? `<button type="button" class="sm planedit" data-act="pedit">Rediger plassering</button>` : ""}`}
    </section>`;
}

// Clicks and changes in the plan. Return true when handled.
export function planClick(act, el) {
  if (act === "pday") { setDate(el.dataset.date); return true; }
  if (act === "pedit") { edit.on = !edit.on; edit.sel = null; render(); return true; }
  if (act === "prot") {
    const d = S.desks.find((x) => x.id === el.dataset.desk);
    const p = positions(S.desks.filter((x) => x.roomId === d.roomId)).get(d.id);
    updateDesk(d.id, { x: p.x, y: p.y, rot: (p.rot + 90) % 180 }).catch(failed("Kunne ikke lagre"));
    return true;
  }
  return false;
}
export function planChange(act, el) {
  if (act !== "paspect") return false;
  updateRoom(el.dataset.room, { planAspect: Number(el.value) }).catch(failed("Kunne ikke lagre"));
  return true;
}

// Dragging a desk in edit mode. A press without movement selects the desk instead.
export function planPointerDown(e) {
  const el = e.target.closest(".plan.editing .pdesk");
  if (!el || e.button > 0) return;
  e.preventDefault();
  const r = el.parentElement.getBoundingClientRect();
  const id = el.dataset.desk;
  const ox = parseFloat(el.style.left), oy = parseFloat(el.style.top);
  let nx = ox, ny = oy, moved = false;
  try { el.setPointerCapture(e.pointerId); } catch { /* not a real pointer (tests) */ }
  setDragging(true);
  const move = (ev) => {
    if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
    moved = true;
    nx = clamp(round(ox + ((ev.clientX - e.clientX) / r.width) * 100));
    ny = clamp(round(oy + ((ev.clientY - e.clientY) / r.height) * 100));
    el.style.left = nx + "%";
    el.style.top = ny + "%";
    el.classList.add("dragging");
  };
  const up = () => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    setDragging(false);
    if (moved) {
      const d = S.desks.find((x) => x.id === id);
      updateDesk(id, { x: nx, y: ny, rot: d?.rot || 0 }).catch(failed("Kunne ikke lagre"));
      edit.sel = id;
    } else edit.sel = edit.sel === id ? null : id;
    render();
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
}
