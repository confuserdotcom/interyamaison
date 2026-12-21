// A phone alert that arrives while the admin is open plays the soft "notification" sound (CON-350).
// A real push is delivered to the admin's service worker through DevTools; nothing leaves the machine.
//   npm run db:seed-users && node scripts/e2e/notification-sound.mjs http://localhost:3112 1440 900
// Checks: the sound plays once per alert; a page opened after the alert stays silent; "Sons : Coupés"
// silences it.
import { readFileSync } from "node:fs";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const { check, done } = checker();
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Names every sound the page starts: the file a buffer was decoded from is remembered, then read back
// when a source node starts it. window.__sounds lists the names, in order.
const SPY = `(() => {
  window.__sounds = [];
  const named = new WeakMap(), fromUrl = new WeakMap();
  const f = window.fetch;
  window.fetch = async function (input, init) {
    const r = await f.call(this, input, init);
    const m = String(input?.url ?? input).match(/\\/admin\\/sounds\\/([\\w-]+)\\.mp3/);
    if (!m) return r;
    const ab = r.arrayBuffer.bind(r);
    r.arrayBuffer = async () => { const a = await ab(); fromUrl.set(a, m[1]); return a; };
    return r;
  };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (a, ...rest) {
    const name = fromUrl.get(a); const buf = await decode.call(this, a, ...rest);
    if (name) named.set(buf, name);
    return buf;
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__sounds.push(named.get(this.buffer) ?? "?"); return start.apply(this, a); };
})()`;

const b = await open(w, h);
const origin = new URL(base).origin;
await b.send("Browser.grantPermissions", { origin, permissions: ["notifications"] });
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: SPY });
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')", 15000);
await b.go(`${base}/admin/requests`, { wait: 2500 });

// the device has phone alerts switched on: its service worker is registered, as PushDevice does it
check(await b.ev(`navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" }).then(() => navigator.serviceWorker.ready).then(() => true, () => false)`), `${tag} the admin's service worker is ready`);
let registrationId = null;
b.on("ServiceWorker.workerRegistrationUpdated", (p) => { for (const r of p.registrations) if (r.scopeURL.endsWith("/admin/") && !r.isDeleted) registrationId = r.registrationId; });
await b.send("ServiceWorker.enable");
for (let t = 0; !registrationId && t < 5000; t += 100) await sleep(100);
check(!!registrationId, `${tag} DevTools sees the registration`);

const push = () => b.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data: JSON.stringify({ title: "Nouvelle demande", body: "Test CON-350", url: "/admin/requests" }) });
const heard = () => b.ev("window.__sounds.filter((s) => s === 'notification').length");

// sound is allowed only after a first key press or click, as for a person
await b.key("Shift");
await sleep(800);
await push();
check(await b.wait("window.__sounds.includes('notification')", 8000), `${tag} an alert that arrives while the admin is open plays the sound`);
await sleep(1500);
check((await heard()) === 1, `${tag} it plays once (${await b.ev("JSON.stringify(window.__sounds)")})`);

// a page opened after the alert does not play it again
await b.go(`${base}/admin/requests`, { wait: 2500 });
await b.key("Shift");
await sleep(2000);
check((await heard()) === 0, `${tag} a page opened later stays silent`);

// "Sons : Coupés" on this device: alerts arrive, nothing plays
await b.ev(`localStorage.setItem("adm-sound", "off")`);
await push();
await sleep(3000);
check((await heard()) === 0, `${tag} with sounds off, an alert plays nothing`);
await b.ev(`localStorage.removeItem("adm-sound")`);

check(b.errors.length === 0, `${tag} no console errors ${JSON.stringify(b.errors.slice(0, 2))}`);
b.close();
process.exit(done());
