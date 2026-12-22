// "Are you coming?": when an owner opens the app, ask about the desk they have today and the next workday.
// A strip above the page content, never on top of it. Each day is confirmed (remembered on users/{uid}, so it is asked once, not once per device) or released.
import { $, esc } from "./util.js";
import { today, askDays, fmtRelative, deskAction } from "./logic.js";
import { S, deskById, stateOf, isConfirmed, confirmDay, releaseDesk, cancelDesk } from "./store.js";
import { toast, failed } from "./ui.js";

let checkedOn = "";   // the day we last looked, so a desk booked later in the same session is not asked about at once
let queue = [];       // [{ deskId, date }] still without an answer

const unanswered = ({ deskId, date }) => {
  const desk = deskById(deskId);
  return !!desk && desk.ownerUid === S.me.uid && date >= today() && stateOf(desk, date).kind === "mine" && !isConfirmed(deskId, date);
};

// Called when data arrives and when the user returns to the app. Looks once per login and day, when everything is loaded.
export function askAttendance() {
  if (!S.me || S.denied) return;
  if (checkedOn !== today() && ["users", "desks", "slots"].every((c) => S.loaded.has(c))) {
    checkedOn = today();
    queue = askDays().flatMap((date) => S.desks.map((d) => ({ deskId: d.id, date }))).filter(unanswered);
  }
  refresh();
}
// Forget everything, on login and logout
export function resetAttendance() {
  checkedOn = "";
  queue = [];
  refresh();
}

let shown = "";
function refresh() {
  queue = queue.filter(unanswered);   // also answered or changed on another device
  const many = S.desks.filter((d) => d.ownerUid === S.me?.uid).length > 1;   // only then is the desk name needed
  const html = queue.map(({ deskId, date }) => {
    const data = `data-desk="${esc(deskId)}" data-date="${date}"`;
    return `<div class="come-row"><span class="txt">På kontoret ${esc(fmtRelative(date))}?${many ? ` <span class="muted">${esc(deskById(deskId).name)}</span>` : ""}</span>
      <button type="button" class="sm" data-come="yes" ${data}>Ja</button>
      <button type="button" class="sm" data-come="no" ${data} title="Frigi pulten så andre kan booke den">Nei, frigi</button></div>`;
  }).join("");
  $("come").classList.toggle("hidden", !queue.length);
  if (html !== shown) $("comeList").innerHTML = shown = html;   // untouched when nothing has changed, to keep the focus
}

function answer(e) {
  const el = e.target.closest("[data-come]");
  if (!el) return;
  const { desk: deskId, date } = el.dataset, desk = deskById(deskId);
  if (desk && unanswered({ deskId, date })) {
    if (el.dataset.come === "yes") {
      confirmDay(deskId, date).catch(failed("Kunne ikke bekrefte"));
      toast(`Bekreftet ${fmtRelative(date)}`);
    } else {
      // a fixed day is released; an extra day the owner booked is cancelled
      const { action } = deskAction(desk, stateOf(desk, date), S.me.uid, date);
      (action === "release" ? releaseDesk : cancelDesk)(desk, date).catch(failed("Kunne ikke frigi"));
      toast(`${desk.name} er frigitt ${fmtRelative(date)}`);
    }
  }
  queue = queue.filter((q) => q.deskId !== deskId || q.date !== date);
  refresh();
}

export function initAttendance() {
  $("comeList").addEventListener("click", answer);
  $("comeLater").addEventListener("click", () => { queue = []; refresh(); });
}
