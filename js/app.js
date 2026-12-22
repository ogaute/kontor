// Entry point: login, the fixed controls in index.html, and the glue between the store and the views.
import { $ } from "./util.js";
import { today, stepWorkday, workday, fmtDate, addDays, weekStart, fmtWeek } from "./logic.js";
import { onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, auth } from "./firebase.js";
import { S, onStoreChange, subscribe, unsubscribeAll } from "./store.js";
import { ui, setRenderer, render, safeRender, setTab, setDate, setDeskDate, deskDate } from "./ui.js";
import { renderRooms, openBooking, showInfo, refreshBookDialog, initRooms, roomsClick } from "./rooms.js";
import { renderDesks, refreshDeskDialog, initDesks, desksClick } from "./desks.js";
import { calendarClick, calendarOpen, toggleCalendar } from "./calendar.js";
import { renderMine, mineClick } from "./mine.js";
import { planChange, planPointerDown } from "./plan.js";
import { askAttendance, resetAttendance, initAttendance } from "./attendance.js";
import { renderAdmin, adminClick, adminChange, adminSubmit } from "./admin.js";

// ---------- auth ----------
onAuthStateChanged(auth, (user) => {
  $("loginView").classList.toggle("hidden", !!user);
  $("appView").classList.toggle("hidden", !user);
  resetAttendance();
  if (user) subscribe(user);
  else { unsubscribeAll(); }
  render();
});
$("googleBtn").addEventListener("click", async () => {
  $("loginErr").textContent = "";
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (err) {
    const msgs = {
      "auth/popup-blocked": "Nettleseren blokkerte innloggingsvinduet. Tillat popup og prøv igjen.",
      "auth/unauthorized-domain": "Domenet er ikke godkjent i Firebase (Authentication → Settings → Authorized domains).",
      "auth/operation-not-allowed": "Google-innlogging er ikke slått på i Firebase ennå.",
    };
    if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(err.code)) return;
    $("loginErr").textContent = msgs[err.code] || ("Innlogging feilet (" + (err.code || err.message) + ").");
  }
});
$("logout").addEventListener("click", () => signOut(auth));

// Make failed writes visible (e.g. rules not published) instead of silently reverting.
window.addEventListener("unhandledrejection", (e) => {
  console.error(e.reason);
  alert("Kunne ikke lagre: " + (e.reason?.code || e.reason?.message || e.reason));
});

// ---------- rendering ----------
const TAB_BTN = { rooms: "tabRooms", desks: "tabDesks", mine: "tabMine", admin: "tabAdmin" };
function renderApp() {
  if (!S.me) return;
  // Until we know whether this user is admin (and if not), the Admin tab falls back to Møterom without forgetting the choice.
  const tab = ui.tab === "admin" && !S.me.admin ? "rooms" : ui.tab;
  Object.entries(TAB_BTN).forEach(([t, id]) => $(id).classList.toggle("active", t === tab));
  $("tabAdmin").classList.toggle("hidden", !S.me.admin);
  const dated = tab === "rooms" || tab === "desks";
  $("dateBar").classList.toggle("hidden", !dated);
  // Møterom steps by day, Pulter by week
  const weekly = tab === "desks", now = workday(today());
  const thisWeek = weekStart(deskDate()) === weekStart(now);
  // "Uke 51 · 14.–18. des." or "mandag 14. desember": the dates are smaller, and on their own line on a phone
  const [head, sep, rest] = (weekly ? fmtWeek(deskDate()) : fmtDate(ui.date)).split(weekly ? /( · )/ : /( )(.*)/);
  $("dayLabel").innerHTML = `${head}<small><i>${sep}</i>${rest}</small>`;
  $("calBtn").setAttribute("aria-expanded", calendarOpen());
  $("calBtn").title = calendarOpen() ? "Skjul kalenderen" : "Vis kalenderen";
  $("prevDay").disabled = weekly ? thisWeek : ui.date <= today();
  $("prevDay").setAttribute("aria-label", weekly ? "Forrige uke" : "Forrige arbeidsdag");
  $("nextDay").setAttribute("aria-label", weekly ? "Neste uke" : "Neste arbeidsdag");
  $("todayBtn").disabled = weekly ? thisWeek : ui.date === now;
  const st = $("status");
  st.textContent = S.status.text;
  st.className = "status " + S.status.cls;
  if (S.denied) {
    $("main").innerHTML = `<div class="empty">Kontoen din (${S.me.email}) har ikke tilgang til kontor-appen.<br>Be en administrator legge den til, eller logg inn med jobbkontoen.</div>`;
    return;
  }
  $("main").innerHTML = { rooms: renderRooms, desks: renderDesks, mine: renderMine, admin: renderAdmin }[tab]();
}
setRenderer(renderApp);
onStoreChange(() => {
  safeRender();
  refreshBookDialog();
  refreshDeskDialog();
  askAttendance();
});

// ---------- header ----------
$("tabRooms").addEventListener("click", () => setTab("rooms"));
$("tabDesks").addEventListener("click", () => setTab("desks"));
$("tabMine").addEventListener("click", () => setTab("mine"));
$("tabAdmin").addEventListener("click", () => setTab("admin"));
// In Pulter a step is a week (same weekday, but never before today)
const step = (dir) => (ui.tab === "desks" ? setDeskDate(addDays(deskDate(), 7 * dir)) : setDate(stepWorkday(ui.date, dir)));
$("prevDay").addEventListener("click", () => step(-1));
$("nextDay").addEventListener("click", () => step(1));
$("todayBtn").addEventListener("click", () => setDate(workday(today())));
$("calBtn").addEventListener("click", toggleCalendar);
$("menuBtn").addEventListener("click", () => $("menu").classList.toggle("hidden"));

// ---------- the views (event delegation on <main>) ----------
$("main").addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  if (act === "book") return openBooking(el.dataset.room);
  if (act === "edit") return openBooking(el.dataset.room, null, el.dataset.id);
  if (act === "info") return showInfo(el.dataset.room, el.dataset.id);
  if (calendarClick(act, el)) return;
  if (roomsClick(act, el, e)) return;
  if (desksClick(act, el)) return;
  if (mineClick(act, el)) return;
  adminClick(act, el);
});
$("main").addEventListener("change", (e) => {
  const el = e.target.closest("[data-act]");
  if (el && !planChange(el.dataset.act, el)) adminChange(el.dataset.act, el);
});
$("main").addEventListener("pointerdown", planPointerDown);
$("main").addEventListener("submit", (e) => {
  const f = e.target.closest("form[data-form]");
  if (!f) return;
  e.preventDefault();
  adminSubmit(f);
});

initRooms();
initDesks();
initAttendance();
// Keep "now" and "today" right when the app is left open, and re-check on return.
setInterval(safeRender, 60_000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { safeRender(); askAttendance(); } });

navigator.clearAppBadge?.().catch(() => {});   // earlier versions put a number on the app icon
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
