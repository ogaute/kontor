// Small pure helpers. No state, no Firebase.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const byOrder = (a, b) => ((a.order ?? 0) - (b.order ?? 0)) || String(a.name).localeCompare(String(b.name), "nb", { numeric: true });
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
