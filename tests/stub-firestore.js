// In-memory Firestore. Plain writes behave like an OFFLINE client: local snapshots fire, but the write promises never
// settle, so code that waits for a write before doing the next thing hangs here, as it would without coverage.
// Transactions need the server in real life, so here they run and resolve.
// The data is in window.__store: { collection: { id: fields } }. window.__onWrite() is called after each change.
const store = window.__store ||= {};
const subs = [];   // { col, filters, cb }
const pending = {};
let n = 0;
const never = () => new Promise(() => {});
const col = (c) => (store[c] ||= {});
const match = (d, filters) => filters.every(({ f, op, v }) => {
  const x = d[f];
  return op === "==" ? x === v : op === ">=" ? x >= v : op === "<=" ? x <= v : op === ">" ? x > v : op === "<" ? x < v
    : op === "array-contains" ? Array.isArray(x) && x.includes(v) : false;
});
const snap = (c, filters = []) => ({
  docs: Object.entries(col(c)).filter(([, d]) => match(d, filters)).map(([id, d]) => ({ id, data: () => structuredClone(d) })),
  metadata: { fromCache: false, hasPendingWrites: false },
});
// one snapshot per collection per tick, like a real batch
const notify = (c) => {
  if (pending[c]) return;
  pending[c] = true;
  setTimeout(() => {
    pending[c] = false;
    subs.filter((s) => s.col === c).forEach((s) => s.cb(snap(c, s.filters)));
    window.__onWrite?.();
  }, 0);
};
const clean = (d) => JSON.parse(JSON.stringify(d));   // drops undefined, turns Timestamps into plain objects
const set = (r, d, opt) => { col(r.col)[r.id] = clean(opt?.merge ? { ...col(r.col)[r.id], ...d } : d); notify(r.col); };
const upd = (r, d) => {
  if (!col(r.col)[r.id]) throw new Error("no document " + r.col + "/" + r.id);
  Object.assign(col(r.col)[r.id], clean(d)); notify(r.col);
};
const del = (r) => { delete col(r.col)[r.id]; notify(r.col); };

export class Timestamp { constructor(s, ns) { this.seconds = s; this.nanoseconds = ns; } }
export const initializeFirestore = () => ({}), persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
export const serverTimestamp = () => new Timestamp(Math.floor(Date.now() / 1000), 0);
export const collection = (db, name) => ({ col: name, filters: [] });
export const doc = (a, b, c) => (a.col ? { col: a.col, id: b || "auto" + Date.now().toString(36) + (++n) } : { col: b, id: c });
export const where = (f, op, v) => ({ f, op, v });
export const query = (ref, ...filters) => ({ col: ref.col, filters: [...ref.filters, ...filters] });
export const onSnapshot = (ref, ...rest) => {
  const s = { col: ref.col, filters: ref.filters || [], cb: rest.find((x) => typeof x === "function") };
  subs.push(s);
  setTimeout(() => s.cb(snap(s.col, s.filters)), 0);
  return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); };
};
export const setDoc = (r, d, opt) => { set(r, d, opt); return never(); };
export const updateDoc = (r, d) => { upd(r, d); return never(); };
export const deleteDoc = (r) => { del(r); return never(); };
export const writeBatch = () => {
  const q = [];
  return {
    set: (r, d, opt) => q.push(() => set(r, d, opt)),
    update: (r, d) => q.push(() => upd(r, d)),
    delete: (r) => q.push(() => del(r)),
    commit: () => { q.forEach((f) => f()); return never(); },
  };
};
export async function runTransaction(db, fn) {
  const q = [];
  const tx = {
    get: async (r) => { const d = col(r.col)[r.id]; return { exists: () => !!d, data: () => structuredClone(d) }; },
    set: (r, d, opt) => { q.push(() => set(r, d, opt)); return tx; },
    update: (r, d) => { q.push(() => upd(r, d)); return tx; },
    delete: (r) => { q.push(() => del(r)); return tx; },
  };
  const out = await fn(tx);
  q.forEach((f) => f());
  return out;
}
