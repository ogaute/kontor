// Unit tests of the pure logic (js/logic.js). Runs in the browser (run.js) and in Node (node tests/unit-node.mjs).
import * as L from "../js/logic.js";

export function unit(ok) {
  ok("addDays across a month", L.addDays("2026-01-31", 1) === "2026-02-01");
  ok("workday skips the weekend forward", L.workday("2026-12-12") === "2026-12-14");        // Sat -> Mon
  ok("workday skips the weekend backward", L.workday("2026-12-13", -1) === "2026-12-11");  // Sun -> Fri
  ok("stepWorkday Fri -> Mon", L.stepWorkday("2026-12-11", 1) === "2026-12-14");
  ok("workdays gives n weekdays", L.workdays("2026-12-10", 4).join() === "2026-12-10,2026-12-11,2026-12-14,2026-12-15");
  ok("owner is asked about today and the next workday", L.askDays("2026-12-14").join() === "2026-12-14,2026-12-15" && L.askDays("2026-12-11").join() === "2026-12-11,2026-12-14");
  ok("in the weekend only about Monday", L.askDays("2026-12-12").join() === "2026-12-14" && L.askDays("2026-12-13").join() === "2026-12-14");
  ok("week from Monday to Friday", L.weekStart("2026-12-20") === "2026-12-14" && L.weekDays("2026-12-16").join() === "2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18");
  ok("week label", /^Uke 51 · 14\.–18\. des/.test(L.fmtWeek("2026-12-16")) && /^Uke 53 · 28\. des.*–1\. jan/.test(L.fmtWeek("2026-12-30")));
  ok("ISO weeks", L.isoWeek("2026-12-08") === 50 && L.isoWeek("2026-01-01") === 1 && L.isoWeek("2021-01-03") === 53);
  ok("addMonths across a year", L.addMonths("2026-12", 1) === "2027-01" && L.addMonths("2027-01", -1) === "2026-12");
  const dec = L.monthWeeks("2026-12"), feb = L.monthWeeks("2027-02");   // 1 Dec 2026 is a Tuesday; Feb 2027 is exactly four weeks
  ok("monthWeeks starts on Monday, blank outside the month", dec.length === 5 && dec[0][0] === null && dec[0][1] === "2026-12-01" && dec[4][3] === "2026-12-31" && dec[4][4] === null);
  ok("monthWeeks has every day once", dec.flat().filter(Boolean).length === 31 && feb.length === 4 && feb.flat().every(Boolean));
  ok("toMin/fromMin", L.toMin("09:45") === 585 && L.fromMin(585) === "09:45");
  ok("fmtDuration", L.fmtDuration(90) === "1 t 30 min" && L.fmtDuration(45) === "45 min" && L.fmtDuration(120) === "2 t");

  const list = [{ id: "a", start: 540, end: 600 }, { id: "b", start: 780, end: 870 }];
  ok("overlap inside", L.conflicts(list, { start: 560, end: 580 }).length === 1);
  ok("back to back is fine", L.conflicts(list, { start: 600, end: 660 }).length === 0);
  ok("ending when the next starts is fine", L.conflicts(list, { start: 480, end: 540 }).length === 0);
  ok("covering two bookings", L.conflicts(list, { start: 500, end: 900 }).length === 2);
  ok("editing ignores itself", L.conflicts(list, { id: "a", start: 550, end: 610 }).length === 0);
  ok("end before start is invalid", L.validBooking({ start: 600, end: 600 }) !== "");

  const owned = { id: "p", ownerUid: "o" }, open = { id: "q", ownerUid: null };
  const k = (d, s, u, date = "2030-01-07") => L.slotState(d, s, u, date).kind;
  ok("owned desk without slot: owner sits there", k(owned, undefined, "x") === "owner" && k(owned, undefined, "o") === "mine");
  ok("released by owner is free", k(owned, { status: "free" }, "x") === "free" && k(owned, { status: "free" }, "o") === "free");
  ok("unowned desk is free", k(open, undefined, "x") === "free");
  ok("booked by me / by others", k(owned, { status: "booked", uid: "x" }, "x") === "mine" && k(owned, { status: "booked", uid: "y" }, "x") === "taken");
  ok("owner sees a lent desk as taken", k(owned, { status: "booked", uid: "y" }, "o") === "taken");

  const day = "2030-01-07", now = "2030-01-07";
  const act = (d, slot, u) => L.deskAction(d, L.slotState(d, slot, u, day), u, day, now).action;
  ok("guest cannot use a desk the owner has not released", act(owned, undefined, "x") === null);
  ok("guest books a released day", act(owned, { status: "free" }, "x") === "book");
  ok("owner releases", act(owned, undefined, "o") === "release");
  ok("owner takes back", act(owned, { status: "free" }, "o") === "reclaim");
  ok("owner cannot take back a lent day", act(owned, { status: "booked", uid: "y" }, "o") === null);
  ok("guest cancels own booking", act(open, { status: "booked", uid: "x" }, "x") === "cancel");
  ok("someone else's booking: nothing to do", act(open, { status: "booked", uid: "y" }, "x") === null);
  ok("nothing on a past day", L.deskAction(open, L.slotState(open, undefined, "x", "2030-01-04"), "x", "2030-01-04", now).action === null);
  // an owner with Monday as the only fixed day
  const part = { id: "p", ownerUid: "o", ownerDays: [1] }, tue = "2030-01-08", tue2 = "2030-01-15";
  const on = (d, slot, u, date) => L.deskAction(d, L.slotState(d, slot, u, date), u, date, now);
  ok("fixed day is the owner's, others are free", k(part, undefined, "x", day) === "owner" && k(part, undefined, "x", tue) === "free");
  ok("no fixed days: always free", k({ ...part, ownerDays: [] }, undefined, "x", day) === "free");
  ok("guest books a day that is not fixed", on(part, undefined, "x", tue).action === "book");
  const none = { ...part, ownerDays: [] };
  const at = (date, now2, u = "x", d = none, slot) => L.deskAction(d, L.slotState(d, slot, u, date), u, date, now2).action;
  ok("guest: from one week before, not earlier", at("2030-01-14", "2030-01-07") === "book" && at("2030-01-14", "2030-01-14") === "book" && at("2030-01-14", "2030-01-06") === null);
  const within = (days, now2) => L.deskAction(none, L.slotState(none, undefined, "x", "2030-01-14"), "x", "2030-01-14", now2, days).action === "book";
  ok("the number of days can be set", within(14, "2029-12-31") && !within(14, "2029-12-30") && within(1, "2030-01-13") && !within(1, "2030-01-12") && within(0, "2030-01-14") && !within(0, "2030-01-13"));
  ok("the button tells when it opens", /^Kan bookes fra/.test(on(part, undefined, "x", tue2).label));
  ok("the limit also covers released days", at("2030-01-21", now, "x", part, { status: "free" }) === null);
  ok("no limit on a desk without an owner", on(open, undefined, "x", tue2).action === "book");
  ok("owner books and cancels an extra day, without limit", on(part, undefined, "o", tue2).action === "book" && on(part, { status: "booked", uid: "o" }, "o", tue2).action === "cancel");
  ok("a booking stands, also for the owner", on(part, { status: "booked", uid: "x" }, "o", tue).action === null);
  ok("slot id is desk and day", L.slotId("p1", day) === "p1_2030-01-07");
}
