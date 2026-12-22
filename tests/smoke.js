// Clicks through the real app on the sample office (fixtures.js), logged in as "me" (owner of Pult 1, admin).
import { workdays, slotId, roomDayId, fmtDate, monthOf, addMonths, addDays, weekDays, weekStart, parseDate, fmtWeek, today, askDays } from "../js/logic.js";
import { askAttendance, resetAttendance } from "../js/attendance.js";

export async function run(t, days) {
  const { S, $, ok, wait, click, all } = t;
  const { d0, d1, d2 } = days;
  const fjord = () => S.roomDays[roomDayId("fjord", d0)].bookings;

  // ---- is the owner coming? (asked when the app opens) ----
  const asking = () => !$("come").classList.contains("hidden");
  const asked = () => all("#come:not(.hidden) [data-come=yes]").map((b) => b.dataset.desk + b.dataset.date).join();
  const come = (yes, d) => click(`#comeList [data-come=${yes}][data-desk=p1][data-date="${d}"]`);
  const reopen = async () => { resetAttendance(); askAttendance(); await wait(); };   // as if the app was opened again
  const all1 = askDays().map((d) => "p1" + d).join();   // one day in the weekend, otherwise two
  ok("owner is asked about their own desk only", asking() && asked() === all1);
  const strip = $("come").getBoundingClientRect();
  ok("in the page, not on top of it", !document.querySelector("dialog[open]") && strip.top >= document.querySelector("header").getBoundingClientRect().bottom - 1
    && strip.bottom <= $("main").getBoundingClientRect().top + 1);
  await click("#comeLater");
  ok("later: closed, nothing saved", !asking() && !S.users.me.confirmed && !S.deskSlots[slotId("p1", d0)]);
  askAttendance();
  ok("not asked again in the same session", !asking());
  await reopen();
  ok("but the next time the app opens", asking() && asked() === all1);
  await come("yes", d0);
  ok("confirmed: remembered, and the desk is kept", S.users.me.confirmed.join() === slotId("p1", d0) && S.users.me.admin && !S.deskSlots[slotId("p1", d0)]);
  for (const d of askDays().slice(1)) await come("yes", d);
  ok("closes when every day is answered", !asking());
  await reopen();
  ok("a confirmed day is not asked about again", !asking());
  t.setDoc({ col: "users", id: "me" }, { ...S.users.me, confirmed: ["p1_2020-01-01"] }); await wait();
  await reopen();
  await come("no", d0);
  ok("no: the desk is released", S.deskSlots[slotId("p1", d0)]?.status === "free" && !asked().includes(d0));
  for (const d of askDays().slice(1)) await come("yes", d);
  await reopen();
  ok("a released day is not asked about", !asking());
  // an extra day on a weekday that is not fixed: cancelled, not released
  t.setDoc({ col: "users", id: "me" }, { ...S.users.me, confirmed: ["p1_2020-01-01"] });
  t.setDoc({ col: "desks", id: "p1" }, { ...S.desks.p1, ownerDays: [] });
  t.setDoc({ col: "deskSlots", id: slotId("p1", d0) }, { deskId: "p1", date: d0, status: "booked", uid: "me", name: "Test Testesen" }); await wait();
  await reopen();
  ok("asked about an extra day the owner booked", asked() === "p1" + d0);
  await come("yes", d0);
  ok("days that have passed are dropped", S.users.me.confirmed.join() === slotId("p1", d0));
  t.setDoc({ col: "users", id: "me" }, { ...S.users.me, confirmed: [] }); await wait();
  await reopen();
  await come("no", d0);
  ok("no: the extra day is cancelled", !S.deskSlots[slotId("p1", d0)] && !asking());
  const { ownerDays: _, ...p1 } = S.desks.p1;
  t.setDoc({ col: "desks", id: "p1" }, p1); await wait();

  // ---- meeting rooms ----
  $("tabRooms").click(); await wait();
  ok("one room shown at a time, with three to choose from", all("#main .vday").length === 1 && all("#main .roompick button").length === 3);
  ok("no view switch", !document.querySelector("#main .viewseg"));
  ok("first room chosen by default", document.querySelector("#main .roompick .on").dataset.room === "fjord");
  ok("Fjorden's two bookings as blocks with titles", all("#main .vblk").length === 2 && /Morgenmøte/.test(all("#main .vblk")[0].textContent));
  ok("hover text has time, title and name", all("#main .vblk")[0].title === "09:00–10:00 Morgenmøte – Kari Nordmann");
  // I am admin, so every booking can be edited; a normal user can only edit their own
  ok("admin can edit every booking", all('#main [data-act=edit]').length === 2);

  await click('#main [data-act=book][data-room=fjord]');
  ok("booking dialog opens", $("bookDlg").open);
  const pickStart = async (m) => { $("bStart").value = String(m); $("bStart").dispatchEvent(new Event("change")); await wait(); };
  await pickStart(9 * 60 + 30);
  ok("clash with Kari's meeting is shown", /Opptatt 09:00–10:00/.test($("bErr").textContent) && $("bSave").disabled);
  ok("busy rooms are marked in the room list", /opptatt/.test($("bRoom").selectedOptions[0].textContent));
  await pickStart(10 * 60);
  ok("10:00–11:00 is free", $("bErr").textContent === "" && !$("bSave").disabled);
  $("bTitle").value = "Kundemøte";
  $("bSave").click(); await wait(150);
  ok("booking saved", fjord().length === 3 && fjord().some((b) => b.title === "Kundemøte" && b.uid === "me" && b.start === 600 && b.end === 660));
  ok("dialog closed", !$("bookDlg").open);
  ok("new booking listed", all("#main .vblk").length === 3);

  await click('#main [data-act=edit][data-id=b2]');
  ok("edit dialog shows the booking", $("bookHead").textContent === "Endre booking" && $("bStart").value === String(13 * 60));
  $("bDur").value = "120"; $("bDur").dispatchEvent(new Event("change")); await wait();
  $("bSave").click(); await wait(150);
  const b2 = fjord().find((b) => b.id === "b2");
  ok("booking extended, not duplicated", fjord().length === 3 && b2.end === 15 * 60 && b2.title === "Planlegging");

  await click('#main [data-act=edit][data-id=b2]');
  $("bRoom").value = "fjell"; $("bRoom").dispatchEvent(new Event("change")); await wait();
  $("bSave").click(); await wait(150);
  ok("booking moved to another room", fjord().length === 2 && S.roomDays[roomDayId("fjell", d0)]?.bookings[0].id === "b2");

  // ---- switching room ----
  await click('#main [data-act=rone][data-room=fjell]');
  ok("switch room", localStorage.getItem("roomOne") === "fjell" && /Planlegging/.test($("main").textContent));
  const v = document.querySelector("#main .vday"), r = v.getBoundingClientRect();
  v.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + 20, clientY: r.top + r.height * (3 * 60 + 20) / (12 * 60) }));
  await wait();
  ok("tap at 10:20 books from 10:15", $("bookDlg").open && $("bStart").value === String(10 * 60 + 15) && $("bRoom").value === "fjell");
  $("bCancel").click();

  // ---- month calendar ----
  const mday = (d) => document.querySelector(`#main .mday[data-date="${d}"]`);
  const showMonth = async (d) => { if (!mday(d)) await click('#main [data-act=mstep][data-n="1"]'); };
  ok("chosen day is marked, with a dot for its booking", mday(d0).classList.contains("on") && mday(d0).classList.contains("has"));
  await click('#main [data-act=rone][data-room=skog]');
  ok("no dot on a day without bookings in this room", !mday(d0).classList.contains("has"));
  await showMonth(d1);
  ok("dot on the day Skogen is booked", mday(d1).classList.contains("has"));
  mday(d1).click(); await wait();
  ok("tapping a day opens it", $("dayLabel").textContent === fmtDate(d1) && mday(d1).classList.contains("on") && /Allmøte/.test($("main").textContent));
  await click('#main [data-act=mstep][data-n="1"]');
  ok("browsing months keeps the chosen day", $("dayLabel").textContent === fmtDate(d1) && !mday(d1) && !!mday(addMonths(monthOf(d1), 1) + "-01"));
  $("todayBtn").click(); await wait();
  ok("the calendar follows the day navigator", mday(d0)?.classList.contains("on"));

  await click("#calBtn");
  ok("calendar can be minimized", !document.querySelector("#main .month") && $("calBtn").getAttribute("aria-expanded") === "false" && localStorage.getItem("calOpen") === "0");

  // ---- desks (whole days) ----
  await click("#tabDesks");
  ok("two views, opening on one office", all("#main .viewseg button").map((b) => b.dataset.mode).join() === "one,plan" && !!document.querySelector("#main .ogrid"));
  ok("opens on the office with my desk", document.querySelector("#main .roompick .on").dataset.room === "k1");
  const cellSel = (desk, date) => `#main .cell[data-desk=${desk}][data-date="${date}"]`;
  const cell = (desk, date) => document.querySelector(cellSel(desk, date))?.textContent.trim();
  const chipOf = (id) => cell(id, d0);
  ok("my desk shows me", chipOf("p1") === "Test");
  ok("Kari's desk shows Kari", chipOf("p2") === "Kari");
  ok("Per's released desk is free", chipOf("p3") === "Ledig");
  ok("no half-day choice in the dialog", !document.querySelector("#deskDlg input[type=radio]"));

  await click('#main [data-act=doffice][data-room=k2]');
  ok("Ola's desk shows Ola", chipOf("p5") === "Ola");
  await click(cellSel("p4", d0));
  ok("unowned desk: book", $("deskDlg").open && $("dGo").dataset.action === "book" && $("dState").textContent === "Ledig");
  $("dGo").click(); await wait();
  ok("unowned desk booked", S.deskSlots[slotId("p4", d0)]?.uid === "me" && S.deskSlots[slotId("p4", d0)].status === "booked");
  ok("chip updated", chipOf("p4") === "Test");

  await click('#main [data-act=doffice][data-room=k1]');
  await click(cellSel("p2", d0));
  ok("owned desk not released: nothing to do", $("deskDlg").open && $("dGo").disabled && $("dState").textContent === "Kari Nordmann sitter her");
  $("dClose").click(); await wait();

  await click(cellSel("p3", d0));
  ok("released day can be booked", $("dGo").dataset.action === "book" && /frigitt/.test($("dState").textContent));
  $("dGo").click(); await wait();
  ok("released day booked", S.deskSlots[slotId("p3", d0)].status === "booked" && S.deskSlots[slotId("p3", d0)].uid === "me");

  await click(cellSel("p1", d0));
  ok("owner can release own desk", $("dGo").dataset.action === "release");
  $("dClose").click(); await wait();

  // ---- one office, days going downward ----
  await click('#main [data-act=dview][data-mode=one]');
  ok("view choice remembered", localStorage.getItem("deskView") === "one");
  ok("a column per desk in Kontor 1", all("#main .ogrid thead [data-act=desk]").map((b) => b.textContent).join() === "Pult 1,Pult 2,Pult 3");
  const week = () => [...new Set(all("#main .ogrid .cell").map((c) => c.dataset.date))].join();
  ok("one week: five rows, past days empty", all("#main .ogrid tbody tr").length === 5 && week() === weekDays(d0).filter((d) => d >= today()).join());
  ok("the date bar shows the week", $("dayLabel").textContent === fmtWeek(d0) && $("prevDay").disabled && $("todayBtn").disabled);
  await click("#nextDay");
  ok("next steps a whole week", $("dayLabel").textContent === fmtWeek(addDays(d0, 7)) && week() === weekDays(addDays(d0, 7)).join());
  await click("#prevDay");
  ok("and back again", $("dayLabel").textContent === fmtWeek(d0) && $("prevDay").disabled);
  await click("#todayBtn");
  ok("minimized in Pulter too", !document.querySelector("#main .month"));
  await click("#calBtn");
  const wk = () => document.querySelector("#main .mweek.on")?.dataset.date;
  ok("week calendar marks the chosen week", wk() === weekDays(d0)[0] && all("#main .mweek.on").length === 1);
  const dotted = (d) => {
    const row = document.querySelector(`#main .mweek[data-date="${weekStart(d)}"]`);
    return row.querySelectorAll("span:not(.wno)")[(parseDate(d).getDay() + 6) % 7].classList.contains("has");
  };
  ok("dot when the owners sit there, but not in the weekend", dotted(weekDays(d0)[4]) && !dotted(addDays(weekDays(d0)[4], 1)));
  await click('#main [data-act=doffice][data-room=k2]');
  ok("dot in Kontor 2", dotted(d0));
  const kept = ["p4", "p5"].map((id) => [id, S.deskSlots[slotId(id, d0)]]);
  kept.forEach(([id]) => t.setDoc({ col: "deskSlots", id: slotId(id, d0) }, { deskId: id, date: d0, status: "free" })); await wait();
  ok("no dot when every desk is free", !dotted(d0));
  kept.forEach(([id, s]) => (s ? t.setDoc({ col: "deskSlots", id: slotId(id, d0) }, s) : t.deleteDoc({ col: "deskSlots", id: slotId(id, d0) }))); await wait();
  await click('#main [data-act=doffice][data-room=k1]');
  await click('#main [data-act=mstep][data-n="1"]');
  ok("browsing months keeps the week", $("dayLabel").textContent === fmtWeek(d0));
  const target = all("#main .mweek")[2].dataset.date;
  await click(`#main .mweek[data-date="${target}"]`);
  ok("tapping a week opens it", wk() === target && $("dayLabel").textContent === fmtWeek(target) && week() === weekDays(target).join());
  await click("#todayBtn");
  ok("the calendar follows the date bar", wk() === weekDays(d0)[0]);
  // d1 and d2 may fall in the week after d0
  const showWeek = async (d) => { await click("#todayBtn"); if (!weekDays(d0).includes(d)) await click("#nextDay"); };
  ok("cells show the state", cell("p1", d0) === "Test" && cell("p2", d0) === "Kari" && cell("p3", d0) === "Test");
  await showWeek(d1);
  ok("Per sits at his own desk the next day", cell("p3", d1) === "Per");
  await showWeek(d0);
  await click('#main [data-act=doffice][data-room=k2]');
  ok("switch office", localStorage.getItem("deskOffice") === "k2" && all("#main .ogrid thead [data-act=desk]").map((b) => b.textContent).join() === "Pult 4,Pult 5");
  ok("Ola's desk is Ola's today", cell("p5", d0) === "Ola");
  await showWeek(d1);
  ok("and lent to Kari the next day", cell("p5", d1) === "Kari");
  await showWeek(d2);
  await click(`#main .cell[data-desk=p5][data-date="${d2}"]`);
  ok("tapping a cell opens that desk and day", $("deskDlg").open && $("dHead").textContent === "Pult 5" && $("dSub").textContent.startsWith(fmtDate(d2))
    && $("dGo").disabled);
  $("dClose").click();

  await showWeek(d0);

  // ---- floor plan ----
  await click('#main [data-act=dview][data-mode=plan]');
  const pd = (id) => document.querySelector(`#main .pdesk[data-desk=${id}]`);
  ok("plan shows the chosen office (Kontor 2)", localStorage.getItem("deskView") === "plan" && all("#main .pdesk").length === 2);
  ok("colour by status", pd("p4").classList.contains("mine") && pd("p5").classList.contains("owner") && /Ola/.test(pd("p5").textContent));
  const bg = (id) => getComputedStyle(pd(id)).backgroundColor;
  ok("my desk has the same colour as other occupied desks", bg("p4") === bg("p5"));
  const dot = (el) => getComputedStyle(el, "::after").content !== "none";
  ok("red dot only on my own desk, with a footnote", dot(pd("p4")) && !dot(pd("p5")) && /Dine plasser/.test(document.querySelector("#main .footnote")?.textContent));
  ok("week calendar on the plan", !!document.querySelector("#main .mweek.on"));
  ok("legend shown", /Ledig/.test(document.querySelector("#main .legend")?.textContent));
  await click(`#main .pdesk[data-desk=p5]`);
  ok("tapping a desk on the plan opens it", $("deskDlg").open && $("dHead").textContent === "Pult 5" && $("dGo").disabled);
  $("dClose").click();

  await showWeek(d1);
  await click(`#main [data-act=pday][data-date="${d1}"]`);
  ok("choosing another day on the plan", pd("p5").classList.contains("taken") && all("#main .dayseg button").length === 5 && document.querySelector("#main .dayseg .on").dataset.date === d1);
  await showWeek(d0);
  await click(`#main [data-act=pday][data-date="${d0}"]`);

  await click('#main [data-act=pedit]');
  ok("edit mode: unplaced desks are dashed", pd("p4").classList.contains("edit") && pd("p4").classList.contains("unplaced"));
  const press = async (el, dx, dy) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ev = (type, px, py) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: px, clientY: py, pointerId: 1, button: 0 }));
    ev("pointerdown", x, y);
    if (dx || dy) { ev("pointermove", x + dx / 2, y + dy / 2); ev("pointermove", x + dx, y + dy); }
    ev("pointerup", x + dx, y + dy);
    await wait();
  };
  const before = { x: parseFloat(pd("p4").style.left), y: parseFloat(pd("p4").style.top) };
  const planW = document.querySelector("#main .plan").getBoundingClientRect().width;
  await press(pd("p4"), planW * 0.2, 0);
  ok("dragging a desk saves its place", Math.abs(S.desks.p4.x - (before.x + 20)) <= 1 && Math.abs(S.desks.p4.y - before.y) <= 1);
  ok("the dragged desk is placed and chosen", !pd("p4").classList.contains("unplaced") && pd("p4").classList.contains("sel"));
  await press(pd("p5"), 0, 0);
  ok("a tap chooses a desk", pd("p5").classList.contains("sel") && /Snu Pult 5/.test($("main").textContent));
  await click("#main [data-act=prot]");
  ok("turning saves rotation and place", S.desks.p5.rot === 90 && Number.isFinite(S.desks.p5.x) && pd("p5").classList.contains("rot"));
  const sh = document.querySelector("#main select[data-act=paspect]");
  sh.value = "1"; sh.dispatchEvent(new Event("change", { bubbles: true })); await wait();
  ok("room shape saved", S.rooms.k2.planAspect === 1);
  await click('#main [data-act=pedit]');
  ok("done editing", !document.querySelector("#main .plan.editing") && !!document.querySelector("#main .legend"));
  await click('#main [data-act=doffice][data-room=k1]');
  ok("Kontor 1 uses the saved places", pd("p1").style.left === "20%" && pd("p3").classList.contains("rot") && pd("p2").classList.contains("owner"));

  // ---- fixed days: Kari has three, so Pult 2 is free on the two others ----
  await click('#main [data-act=dview][data-mode=one]');
  const goTo = async (d) => { await click("#todayBtn"); for (let i = 0; i < 9 && $("dayLabel").textContent !== fmtWeek(d); i++) await click("#nextDay"); };
  const x = addDays(workdays(d0, 5).find((d) => !S.desks.p2.ownerDays.includes(parseDate(d).getDay())), 7);   // more than a week ahead
  await goTo(x);
  const chipAt = (d) => document.querySelector(cellSel("p2", d) + " .chip").classList;
  ok("free on a day that is not Kari's, but not open yet", cell("p2", x) === "Ledig" && chipAt(x).contains("later") && /en uke før/.test($("main").textContent));
  await click(cellSel("p2", x));
  ok("the dialog tells the fixed days and when it opens", /Eier: Kari Nordmann \(fast /.test($("dSub").textContent) && $("dGo").disabled && /^Kan bookes fra/.test($("dGo").textContent));
  $("dClose").click();
  await click('#main [data-act=doffice][data-room=k2]');
  const y = weekDays(addDays(d0, 14))[0];
  await goTo(y);
  ok("a desk without an owner has no limit", !document.querySelector(cellSel("p4", y) + " .chip").classList.contains("later"));
  await click(cellSel("p4", y));
  ok("and can be booked weeks ahead", $("dGo").dataset.action === "book");
  $("dClose").click();
  await click('#main [data-act=doffice][data-room=k1]');
  await click("#todayBtn");
  // Kari drops d0's weekday, so it is free and open now
  const kari = { ...S.desks.p2 };
  t.setDoc({ col: "desks", id: "p2" }, { ...kari, ownerDays: kari.ownerDays.filter((n) => n !== parseDate(d0).getDay()) }); await wait();
  ok("open on the day itself", cell("p2", d0) === "Ledig" && !chipAt(d0).contains("later"));
  await click(cellSel("p2", d0));
  $("dGo").click(); await wait();
  ok("booked", S.deskSlots[slotId("p2", d0)]?.uid === "me" && cell("p2", d0) === "Test");
  await click(cellSel("p2", d0));
  $("dGo").click(); await wait();
  ok("cancelled: free again, without a document", !S.deskSlots[slotId("p2", d0)] && cell("p2", d0) === "Ledig");
  t.setDoc({ col: "desks", id: "p2" }, kari); await wait();
  await click("#todayBtn");

  // ---- mine ----
  await click("#tabMine");
  ok("nothing about requests or notifications", !/orespørs|arsler/.test($("main").textContent));

  const own = (date) => `#main [data-act=own][data-desk=p1][data-date="${date}"]`;
  ok("one chip per day for my desk", all("#main [data-act=own]").length === 10 && !document.querySelector("#main [data-act=ownday]"));
  ok("lent day cannot be toggled", document.querySelector(own(d2)).disabled);
  await click(own(d0));
  ok("own desk released", S.deskSlots[slotId("p1", d0)]?.status === "free");
  await click(own(d0));
  ok("and taken back", !S.deskSlots[slotId("p1", d0)]);

  const wd = parseDate(d0).getDay(), fix = `#main [data-act=fixday][data-desk=p1][data-n="${wd}"]`;
  ok("all five days are fixed until I choose", all("#main [data-act=fixday].on").length === 5 && !S.desks.p1.ownerDays);
  await click(fix);
  ok("fixed day removed: the desk is free", S.desks.p1.ownerDays.length === 4 && !S.desks.p1.ownerDays.includes(wd) && /Ledig$/.test(document.querySelector(own(d0)).textContent));
  await click(own(d0));
  ok("owner books an extra day", S.deskSlots[slotId("p1", d0)]?.status === "booked" && S.deskSlots[slotId("p1", d0)].uid === "me");
  await click(own(d0));
  ok("and cancels it", !S.deskSlots[slotId("p1", d0)]);
  await click(fix);
  ok("fixed day back", S.desks.p1.ownerDays.join() === "1,2,3,4,5" && /Meg$/.test(document.querySelector(own(d0)).textContent));

  ok("my bookings listed", /Fjellet/.test($("main").textContent) && /Pult 4/.test($("main").textContent));
  await click(`#main [data-act=undesk][data-desk=p4]`);
  ok("desk booking cancelled", !S.deskSlots[slotId("p4", d0)]);
  await click(`#main [data-act=undesk][data-desk=p3]`);
  ok("cancelling on a released day makes it free again", S.deskSlots[slotId("p3", d0)].status === "free" && !S.deskSlots[slotId("p3", d0)].uid);

  // ---- admin ----
  await click("#tabAdmin");
  const form = document.querySelector('#main form[data-form=room][data-type=meeting]');
  form.elements.name.value = "Lille rom"; form.elements.capacity.value = "2";
  form.requestSubmit(); await wait();
  ok("meeting room added", Object.values(S.rooms).some((r) => r.name === "Lille rom" && r.capacity === 2 && r.type === "meeting"));
  const apage = (p) => click(`#main [data-act=apage][data-page=${p}]`);
  ok("one page per function", all("#main .admin nav button").length === 4 && !document.querySelector("#main select[data-act=owner]"));
  await apage("users");
  ok("users with their desks", all("#main .adm tbody tr").length === 7 && /Test Testesen.*Pult 1/s.test($("main").textContent));
  await apage("desks");
  ok("page is remembered", localStorage.getItem("adminPage") === "desks" && document.querySelector("#main nav .on").dataset.page === "desks");
  const sel = document.querySelector("#main select[data-act=owner][data-id=p4]");
  sel.value = "per"; sel.dispatchEvent(new Event("change", { bubbles: true })); await wait();
  ok("owner set", S.desks.p4.ownerUid === "per");
  // how far ahead others can book an owned desk
  await apage("rules");
  const setDays = async (v) => { const el = $("guestDays"); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); await wait(); };
  ok("seven days until an admin has chosen", $("guestDays").value === "7" && !S.settings?.app);
  const alert0 = window.alert; let warned = 0;
  window.alert = () => { warned++; };
  await setDays("-1"); await setDays("2.5"); await setDays("");
  window.alert = alert0;
  ok("only whole numbers from 0", warned === 3 && !S.settings?.app && $("guestDays").value === "7");
  await setDays("30");
  ok("the limit is saved", S.settings.app.guestDays === 30 && /fra 30 dager før/.test($("main").textContent));
  await click("#tabDesks");
  await goTo(x);
  ok("and opens desks further ahead", cell("p2", x) === "Ledig" && !chipAt(x).contains("later"));
  await click("#tabAdmin");
  await setDays("0");
  await click("#tabDesks");
  ok("0 = the same day only", chipAt(x).contains("later") && /kan bookes samme dag/.test($("main").textContent));
  await click(cellSel("p2", x));
  ok("the dialog follows the limit", $("dGo").disabled && /^Kan bookes fra/.test($("dGo").textContent));
  $("dClose").click();
  await click("#tabAdmin");

  await apage("desks");
  // p2 goes from Kari to Nina: one released day, and one booking on a released day
  const slot2 = (d, s) => t.setDoc({ col: "deskSlots", id: slotId("p2", d) }, { deskId: "p2", date: d, ...s });
  slot2(d0, { status: "free" }); slot2(d1, { status: "booked", uid: "jonas", name: "Jonas Vik", wasFree: true }); await wait();
  const pick = async (uid, answer) => {
    const el = document.querySelector("#main select[data-act=owner][data-id=p2]"), old = window.confirm;
    let asked = "";
    window.confirm = (m) => { asked = m; return answer; };
    el.value = uid; el.dispatchEvent(new Event("change", { bubbles: true })); await wait();
    window.confirm = old;
    return asked;
  };
  const days2 = S.desks.p2.ownerDays.join();
  ok("changing owner asks first", /^Bytte eier av Pult 2 fra Kari Nordmann til Nina Dahl\? 1 booking blir stående\./.test(await pick("nina", false)));
  ok("saying no changes nothing", S.desks.p2.ownerUid === "kari" && S.desks.p2.ownerDays.join() === days2 && !!S.deskSlots[slotId("p2", d0)]
    && document.querySelector("#main select[data-act=owner][data-id=p2]").value === "kari");
  await pick("nina", true);
  ok("new owner gets every day", S.desks.p2.ownerUid === "nina" && S.desks.p2.ownerDays.length === 5 && !S.deskSlots[slotId("p2", d0)]);
  ok("bookings stand", S.deskSlots[slotId("p2", d1)]?.uid === "jonas" && S.deskSlots[slotId("p2", d1)].wasFree === false);
  ok("removing the owner asks too", /^Fjerne Nina Dahl som eier av Pult 2\?/.test(await pick("", true)) && S.desks.p2.ownerUid === null);
  const dform = document.querySelector('#main form[data-form=desk][data-room=k2]');
  dform.elements.name.value = "Pult 6"; dform.requestSubmit(); await wait();
  ok("the new desk shows at once", all("#main [data-act=dname]").some((i) => i.value === "Pult 6"));
  ok("desk added", Object.values(S.desks).some((d) => d.name === "Pult 6" && d.roomId === "k2" && d.ownerUid === null));
}
