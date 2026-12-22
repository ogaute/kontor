// Mine: the next days of the desk I own, and my bookings.
import { esc } from "./util.js";
import { today, workdays, fmtRelative, fmtSpan, parseDate, deskAction, ownerDays, ALL_DAYS, DAY_NAMES } from "./logic.js";
import { S, deskById, roomById, stateOf, releaseDesk, reclaimDesk, bookDesk, cancelDesk, updateDesk,
  cancelRoomBooking } from "./store.js";
import { toast, failed } from "./ui.js";
import { first } from "./desks.js";

const OWN_DAYS = 10;   // workdays shown for the desk I own

const shortDate = (d) => parseDate(d).toLocaleDateString("nb-NO", { day: "numeric", month: "short" });

export function renderMine() {
  const now = today();
  const out = [];

  // The desk(s) I own: the fixed weekdays, and the next days, where a tap changes one day
  const own = S.desks.filter((d) => d.ownerUid === S.me.uid);
  own.forEach((desk) => {
    const days = workdays(now, OWN_DAYS);
    out.push(`<h2>${esc(desk.name)} – din pult</h2>
      <p class="hint">Velg dagene du vanligvis er på kontoret. Da er pulten din uten at du booker. De andre dagene kan alle booke den.</p>
      <div class="own" role="group" aria-label="Faste dager og unntak">${ALL_DAYS.map((n) => {
        const on = ownerDays(desk).includes(n);
        return `<button type="button" class="fix${on ? " on" : ""}" data-act="fixday" data-desk="${desk.id}" data-n="${n}" aria-pressed="${on}">${DAY_NAMES[n]}</button>`;
      }).join("")}
      <p class="hint">Unntak: trykk på en dag for å frigi den, ta den tilbake, eller booke en ekstra dag.</p>
      ${days.map((d, i) => {
        const st = stateOf(desk, d);
        const label = st.kind === "mine" ? "Meg" : st.kind === "free" ? "Ledig" : first(st.name);
        // the first day goes under its weekday; the rest follow
        return `<button class="chip ${st.kind}${d === now ? " now" : ""}" data-act="own" data-desk="${desk.id}" data-date="${d}" title="${esc(fmtRelative(d, now))}"
          ${i ? "" : `style="grid-column-start:${parseDate(d).getDay()}"`} ${st.kind === "taken" ? "disabled" : ""}><small>${d === now ? "i dag" : esc(shortDate(d))}</small>${esc(label)}</button>`;
      }).join("")}</div>`);
  });

  // My bookings
  const rows = [];
  S.roomDays.forEach((day) => (day.bookings || []).filter((b) => b.uid === S.me.uid).forEach((b) => {
    if (roomById(day.roomId)) rows.push({ date: day.date, sort: b.start, html: `${esc(roomById(day.roomId).name)} ${fmtSpan(b)}${b.title ? " · " + esc(b.title) : ""}`,
      btn: `data-act="unroom" data-room="${day.roomId}" data-date="${day.date}" data-id="${esc(b.id)}"` });
  }));
  S.slots.forEach((s) => {
    if (s.status !== "booked" || s.uid !== S.me.uid || !deskById(s.deskId)) return;
    rows.push({ date: s.date, sort: -1, html: `${esc(deskById(s.deskId).name)}`,
      btn: `data-act="undesk" data-desk="${s.deskId}" data-date="${s.date}"` });
  });
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.sort - b.sort);
  out.push(`<h2>Dine bookinger</h2>` + (rows.length
    ? `<section class="card"><ul>${rows.map((r) => `<li><span class="when">${esc(fmtRelative(r.date, now))}</span><span class="txt">${r.html}</span>
        <button class="ico" ${r.btn} aria-label="Avbestill">✕</button></li>`).join("")}</ul></section>`
    : `<p class="hint">Ingen kommende bookinger.</p>`));

  return `<div class="narrow">${out.join("")}</div>`;
}

export function mineClick(act, el) {
  const id = el.dataset.id;
  switch (act) {
    case "own": {
      const desk = deskById(el.dataset.desk), date = el.dataset.date;
      const act = deskAction(desk, stateOf(desk, date), S.me.uid, date).action;
      const run = { release: releaseDesk, reclaim: reclaimDesk, book: bookDesk, cancel: cancelDesk }[act];
      if (run) run(desk, date).catch(failed("Kunne ikke lagre"));
      else toast("Plassen er booket den dagen");
      return true;
    }
    case "fixday": {
      const desk = deskById(el.dataset.desk), n = Number(el.dataset.n), days = ownerDays(desk);
      updateDesk(desk.id, { ownerDays: ALL_DAYS.filter((d) => (d === n) !== days.includes(d)) }).catch(failed("Kunne ikke lagre"));
      return true;
    }
    case "undesk": {
      const desk = deskById(el.dataset.desk);
      if (confirm("Avbestille pulten?")) cancelDesk(desk, el.dataset.date).catch(failed("Kunne ikke avbestille"));
      return true;
    }
    case "unroom": {
      if (!confirm("Slette bookingen av møterommet?")) return true;
      if (!navigator.onLine) { alert("Du er frakoblet."); return true; }
      cancelRoomBooking(el.dataset.room, el.dataset.date, id).then(() => toast("Bookingen er slettet"), failed("Kunne ikke slette"));
      return true;
    }
  }
  return false;
}
