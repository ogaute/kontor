// Test runner. Open tests/ through a local web server (python -m http.server), then tests/index.html.
import { setDoc, deleteDoc } from "./stub-firestore.js";
import { unit } from "./unit.js";
import { mountApp } from "./mount.js";
import { seed } from "./fixtures.js";
import { run } from "./smoke.js";

const S = window.__store, $ = (id) => document.getElementById(id);
const out = [], errs = [];
let failed = 0;
const ok = (name, cond) => { if (!cond) failed++; out.push((cond ? "PASS " : "FAIL ") + name); };
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
window.alert = (m) => errs.push("alert: " + m);
window.confirm = () => true;
window.addEventListener("error", (e) => errs.push("error: " + e.message));
window.addEventListener("unhandledrejection", (e) => errs.push("rejection: " + (e.reason?.message || e.reason)));

const t = {
  S, $, ok, wait,
  deleteDoc: (r) => { deleteDoc(r); },
  setDoc: (r, d) => { setDoc(r, d); },   // never awaited: the stub's writes do not settle
  all: (sel) => [...document.querySelectorAll(sel)],
  click: async (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error("not found: " + sel);
    el.click(); await wait();
  },
};

try {
  unit(ok);
  ["tab", "roomOne", "deskView", "deskOffice", "calOpen", "adminPage"].forEach((k) => localStorage.removeItem(k));
  localStorage.setItem("calOpen", "1");   // the default depends on the window width
  const days = seed(S);
  await mountApp();
  await wait(200);
  await run(t, days);
} catch (e) { errs.push("EXCEPTION " + (e.stack || e)); }

const pre = document.createElement("pre");
pre.id = "testout";
pre.textContent = `\n${out.length - failed} passed, ${failed} failed\n` + out.join("\n") + "\nERRORS: " + JSON.stringify(errs) + "\nEND\n";
document.body.appendChild(pre);
document.title = (failed || errs.length ? "FEIL" : "OK") + " – Kontor tester";
