// Sample office shared by the tests and the playground. Dates are relative to today so it never goes stale.
import { today, parseDate, workday, stepWorkday, slotId, roomDayId } from "../js/logic.js";

export const PEOPLE = {
  me: { name: "Test Testesen", email: "test@example.com", admin: true },
  kari: { name: "Kari Nordmann", email: "kari@example.com" },
  per: { name: "Per Hansen", email: "per@example.com" },
  ola: { name: "Ola Berg", email: "ola@example.com" },
  // these do not own a desk
  nina: { name: "Nina Dahl", email: "nina@example.com" },
  jonas: { name: "Jonas Vik", email: "jonas@example.com" },
  sara: { name: "Sara Moen", email: "sara@example.com" },
};
export function seed(S) {
  const d0 = workday(today()), d1 = stepWorkday(d0, 1), d2 = stepWorkday(d1, 1);
  S.users = Object.fromEntries(Object.entries(PEOPLE).map(([id, p]) => [id, { ...p }]));
  S.rooms = {
    fjord: { name: "Fjorden", type: "meeting", capacity: 8, order: 0 },
    fjell: { name: "Fjellet", type: "meeting", capacity: 4, order: 1 },
    skog: { name: "Skogen", type: "meeting", capacity: 14, order: 2 },
    k1: { name: "Kontor 1", type: "office", order: 3, planAspect: 1.6 },
    k2: { name: "Kontor 2", type: "office", order: 4 },
  };
  S.desks = {
    // Kari has three fixed days; the other owners have not chosen, so every day is theirs.
    // Kontor 1 has a floor plan; Kontor 2's desks are not placed yet
    p1: { name: "Pult 1", roomId: "k1", ownerUid: "me", order: 0, x: 20, y: 25, rot: 0 },
    p2: { name: "Pult 2", roomId: "k1", ownerUid: "kari", ownerDays: [d0, d1, d2].map((d) => parseDate(d).getDay()).sort(), order: 1, x: 40, y: 25, rot: 0 },
    p3: { name: "Pult 3", roomId: "k1", ownerUid: "per", order: 2, x: 80, y: 60, rot: 90 },
    p4: { name: "Pult 4", roomId: "k2", ownerUid: null, order: 0 },
    p5: { name: "Pult 5", roomId: "k2", ownerUid: "ola", order: 1 },
  };
  S.roomDays = {
    [roomDayId("fjord", d0)]: { roomId: "fjord", date: d0, bookings: [
      { id: "b1", start: 9 * 60, end: 10 * 60, title: "Morgenmøte", uid: "kari", name: "Kari Nordmann" },
      { id: "b2", start: 13 * 60, end: 14 * 60 + 30, title: "Planlegging", uid: "me", name: "Test Testesen" }] },
    [roomDayId("skog", d1)]: { roomId: "skog", date: d1, bookings: [
      { id: "b3", start: 10 * 60, end: 12 * 60, title: "Allmøte", uid: "per", name: "Per Hansen" }] },
  };
  S.deskSlots = {
    // Per has released his desk on the first day
    [slotId("p3", d0)]: { deskId: "p3", date: d0, status: "free" },
    // Ola's desk is lent out to Kari the day after
    [slotId("p5", d1)]: { deskId: "p5", date: d1, status: "booked", uid: "kari", name: "Kari Nordmann" },
    // Nina has no desk of her own and has booked the one without an owner
    [slotId("p4", d1)]: { deskId: "p4", date: d1, status: "booked", uid: "nina", name: "Nina Dahl" },
    // Kari has booked my desk the day after that
    [slotId("p1", d2)]: { deskId: "p1", date: d2, status: "booked", uid: "kari", name: "Kari Nordmann" },
  };
  return { d0, d1, d2 };
}
