// The app on the sample office (fixtures.js). Switch user in the banner to see the app as a colleague:
// the data is kept in sessionStorage for this tab, so it survives the reload. «Start på nytt» resets it.
import { PEOPLE, seed } from "./fixtures.js";

const KEY = "kontor-playground";
const as = new URLSearchParams(location.search).get("as") || "me";
const p = PEOPLE[as] || PEOPLE.me;
window.__user = { uid: PEOPLE[as] ? as : "me", email: p.email, displayName: p.name, emailVerified: true };
const saved = sessionStorage.getItem(KEY);
window.__store = saved ? JSON.parse(saved) : {};
if (!saved) seed(window.__store);
window.__onWrite = () => sessionStorage.setItem(KEY, JSON.stringify(window.__store));
window.__onWrite();

const { mountApp } = await import("./mount.js");
await mountApp();
const banner = document.createElement("div");
banner.id = "playBanner";
banner.innerHTML = `🧪 Lekeplass, falske data. Du er
  <select id="playAs">${Object.entries(PEOPLE).map(([id, x]) => `<option value="${id}" ${id === window.__user.uid ? "selected" : ""}>${x.name}${x.admin ? " (admin)" : ""}</option>`).join("")}</select>
  <button id="playReset">Start på nytt</button>`;
document.body.prepend(banner);
document.getElementById("playAs").addEventListener("change", (e) => { location.search = "?as=" + e.target.value; });
document.getElementById("playReset").addEventListener("click", () => { sessionStorage.removeItem(KEY); location.reload(); });
