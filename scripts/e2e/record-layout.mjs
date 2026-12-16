// CON-182: the record page of the admin kit and its fields that save themselves, on the preview
// page (made-up data, nothing is written). The server must run with ADMIN_PREVIEW=1:
//   ADMIN_PREVIEW=1 npx next start -p 3112
//   npm run db:seed-users && node scripts/e2e/record-layout.mjs http://localhost:3112 390 844 fr
// SHOTS=<dir> saves a screenshot of each state.
import { mkdirSync, readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768, tag = `${w}px ${lang}`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (b, n, full = false) => shots && b.shot(`${shots}/record-${n}-${lang}-${w}.png`, { full });

const T = {
  fr: { making: "En fabrication", ready: "Prête", confirmed: "Confirmée", saved: "Statut → En fabrication", undo: "Annuler", undone: "Annulé", refused: "Pas enregistré", offline: "Hors ligne · les changements reprendront à la reconnexion" },
  en: { making: "In production", ready: "Ready", confirmed: "Confirmed", saved: "Status → In production", undo: "Undo", undone: "Undone", refused: "Not saved", offline: "Offline · changes will resume when you reconnect" },
}[lang];

const b = await open(w, h);
await loginAs(b, base, team.staff);
await b.ev(`document.cookie = "adm-lang=${lang}; Path=/admin; SameSite=Lax"`);
await b.go(`${base}/admin/preview/record`);
check(await b.wait("!!document.querySelector('[data-record-layout]')"), `${tag}: the page opens (is the server started with ADMIN_PREVIEW=1?)`);
check((await b.ev("document.documentElement.lang")) === lang, `${tag}: in ${lang}`);
await shot(b, "page");
await shot(b, "full", true);

const STATUS = "[data-record-facts] [data-inline-control]";
const status = () => b.ev(`document.querySelector('${STATUS}').textContent.trim()`);
const hasToast = (s, ms = 4000) => b.wait(`(document.querySelector('.adm-toasts')?.innerText ?? '').includes(${JSON.stringify(s)})`, ms);
const option = (label) => `[...document.querySelectorAll('[role=option]')].find((e) => e.checkVisibility() && e.textContent.trim() === ${JSON.stringify(label)})`;
const toastButton = (label) => `[...document.querySelectorAll('.adm-toasts button')].find((e) => e.textContent.trim() === ${JSON.stringify(label)})`;
const pick = async (label) => {
  await b.click(STATUS);
  check(await b.wait(`!!${option(label)}`, 4000), `${tag}: the status list offers "${label}"`);
  await b.ev(`${option(label)}.click()`);
};
const answer = (v) => b.click(`[data-preview-answer] input[value="${v}"]`);

// ---- layout
const box = (sel) => b.ev(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,b:r.bottom}})()`);
const rail = await box("[data-record-facts]"), main = await box("[data-record-main]");
if (phone) check(rail.b <= main.y && Math.abs(rail.w - main.w) < 1, `${tag}: the facts sit above the main column, same width`);
else check(Math.round(rail.w) === 320 && rail.x >= main.x + main.w && Math.abs(rail.y - main.y) < 1, `${tag}: the facts are a 320 px rail on the right (${Math.round(rail.w)} px)`);
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: no sideways scroll`);
check((await b.ev("document.querySelectorAll('main, [role=main]').length")) === 1, `${tag}: one main landmark`);
const solid = await b.ev(`(()=>{const ink=getComputedStyle(document.querySelector('[data-record-action=primary]')).backgroundColor;return [...document.querySelectorAll('[data-record-layout] :is(a,button)')].filter((e)=>getComputedStyle(e).backgroundColor===ink).length})()`);
check(solid === 1, `${tag}: one solid button in the view (${solid})`);
const heights = await b.ev("[...new Set([...document.querySelectorAll('[data-record-facts] [data-inline-control]')].map((e) => Math.round(e.getBoundingClientRect().height)))]");
check(heights.length === 1, `${tag}: the facts' fields share one height (${heights.join(", ")})`);
if (phone) {
  const small = await b.ev(`[...document.querySelectorAll('[data-record-layout] :is(button, input:not([type=radio])), [data-record-layout] a')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).map((e) => e.textContent || e.type)`);
  check(small.length === 0, `${tag}: every control is 44 px tall (${small.join(", ")})`);
} else {
  // a shorter window, so the page has somewhere to scroll
  const size = (height) => b.send("Emulation.setDeviceMetricsOverride", { width: w, height, deviceScaleFactor: 1, mobile: false });
  await size(600);
  await b.ev("window.scrollTo(0, document.documentElement.scrollHeight)"); await sleep(300);
  const y = await b.ev("scrollY"), bar = await b.ev("document.querySelector('.astryx-app-shell-header')?.getBoundingClientRect().bottom ?? 0");
  const r = await box("[data-record-facts]");
  check(y > 40 && r.y >= bar && r.y <= bar + 40, `${tag}: the rail stays in view under the top bar (scrolled ${y}, rail at ${Math.round(r.y)}, bar ends at ${Math.round(bar)})`);
  await b.ev("window.scrollTo(0, 0)");
  await size(h);
}

// ---- CON-186: on a phone one bar, the record's, in place of the tab bar
if (phone) {
  const bar = await box("[data-record-actions]");
  check(bar.x === 0 && Math.round(bar.w) === w && Math.round(bar.b) === h, `${tag}: the buttons are a full-width bar at the bottom`);
  check(await b.ev(`!document.querySelector('[data-nav="bar"]').checkVisibility()`), `${tag}: the tab bar is gone`);
  const shown = await b.ev("[...document.querySelectorAll('[data-record-actions] :is(a,button)')].filter((e) => e.checkVisibility()).length");
  check(shown === 2, `${tag}: the bar holds the primary and "…" (${shown})`);
  await b.ev("window.scrollTo(0, document.documentElement.scrollHeight)"); await sleep(300);
  check((await box("[data-record-main]")).b <= bar.y, `${tag}: at the end of the page nothing is left under the bar`);
  await b.ev("window.scrollTo(0, 0)");
  // a finger, not a mouse: the menu comes up as a sheet
  await b.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await b.click("[data-record-actions] button[aria-haspopup]");
  const items = "[...document.querySelectorAll('dialog[open] :is(a, button), [role=dialog] :is(a, button)')].filter((e) => e.checkVisibility() && e.textContent.trim())";
  check(await b.wait(`${items}.length === 3`, 4000), `${tag}: "…" holds the second step and the menu`);
  await sleep(400);
  const low = await b.ev(`${items}.map((e) => Math.round(e.closest('li').getBoundingClientRect().height)).filter((y) => y < 44)`);
  check(low.length === 0, `${tag}: every entry is 44 px or more (${low.join(", ")})`);
  await shot(b, "menu");
  // the row takes the tap, not only its words: press its top edge
  const edge = await b.ev(`(()=>{const r=${items}[1].closest('li').getBoundingClientRect();return {x:r.x+r.width-30,y:r.y+4}})()`);
  for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...edge, button: "left", clickCount: 1 });
  check(await b.wait("location.hash === '#print'", 4000), `${tag}: a tap at the edge of an entry counts`);
  await b.wait("!document.querySelector('dialog[open]')", 4000); await sleep(400);
  await b.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await b.go(`${base}/admin/preview/record`);
} else check(await b.ev("getComputedStyle(document.querySelector('[data-record-actions]')).position === 'static'"), `${tag}: the buttons stay beside the name`);

// ---- keyboard: Tab from the back link meets the header, then the facts, then the work
await b.ev("document.querySelector('[data-record-back]').focus()");
const seen = ["header"];
for (let i = 0; i < 24; i++) {
  await b.key("Tab");
  const part = await b.ev(`(()=>{const p=document.activeElement.closest('[data-record-header],[data-record-facts],[data-record-main]');
    return p && (p.matches('[data-record-header]')?'header':p.matches('[data-record-facts]')?'facts':'main')})()`);
  if (!part) break;
  if (seen.at(-1) !== part) seen.push(part);
}
check(seen.join() === "header,facts,main", `${tag}: Tab goes header, facts, main (${seen.join()})`);

// ---- saved, then undone
await pick(T.making);
check((await status()) === T.making, `${tag}: the new status shows at once`);
check(await hasToast(T.saved), `${tag}: the toast says "${T.saved}"`);
await sleep(300); // the toast has finished fading in
if (phone) check(await b.ev("document.querySelector('.adm-toasts button').getBoundingClientRect().bottom <= document.querySelector('[data-record-actions]').getBoundingClientRect().top"), `${tag}: the toast sits above the bar`);
await shot(b, "saved");
await b.ev(`${toastButton(T.undo)}.click()`);
check(await hasToast(T.undone), `${tag}: undo says "${T.undone}"`);
check((await status()) === T.confirmed, `${tag}: the old status is back`);

// ---- CON-178: a click straight after undo, while the undo is still on its way
await pick(T.making);
await hasToast(T.saved);
await answer("slow");
await b.ev(`${toastButton(T.undo)}.click()`);
await pick(T.ready);
check((await status()) === T.ready, `${tag}: a click right after undo shows at once`);
check(await b.wait("!!document.querySelector('[data-inline-saving]')", 1500), `${tag}: a slow save shows a spinner`);
await shot(b, "saving");
check(await hasToast(`→ ${T.ready}`, 8000), `${tag}: that click is saved, not lost`);
check((await status()) === T.ready, `${tag}: and stays`);

// ---- refused
await answer("refuse");
await pick(T.making);
check(await b.wait("!!document.querySelector('[data-inline-retry]')"), `${tag}: a refusal offers to try again`);
check((await status()) === T.ready && (await b.ev("document.querySelector('[data-record-facts]').innerText")).includes(T.refused), `${tag}: the old status is back, with "${T.refused}"`);
check(await b.ev(`document.querySelector('${STATUS}').getAttribute('aria-invalid') === 'true'`), `${tag}: the field is marked wrong`);
await b.ev("window.scrollTo(0, 0)");
await shot(b, "refused");

// ---- offline, then back
const net = (offline) => b.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await b.send("Network.enable");
await net(true);
check(await b.wait(`document.querySelector('[data-offline-banner]')?.innerText.trim() === ${JSON.stringify(T.offline)}`), `${tag}: offline, the banner says so`);
check(await b.ev("[...document.querySelectorAll('[data-inline-control], [data-inline-retry]')].every((e) => e.disabled)"), `${tag}: offline, the fields are disabled`);
await b.ev("window.scrollTo(0, 0)"); await sleep(200);
await shot(b, "offline");
await net(false);
check(await b.wait("!document.querySelector('[data-offline-banner]')"), `${tag}: back online, the banner goes`);
await answer("ok");
await b.click("[data-inline-retry]");
check(await hasToast(T.saved), `${tag}: trying again saves the change that was refused`);
check(await b.ev(`document.activeElement === document.querySelector('${STATUS}')`), `${tag}: the focus goes back to the field`);

// ---- the primary moves the record on, and the rail follows
await b.click("[data-record-action=primary]");
check(await b.wait(`document.querySelector('${STATUS}').textContent.trim() === ${JSON.stringify(T.ready)}`), `${tag}: the primary changes the step and the rail shows it`);

check(b.errors.length === 0, `${tag}: no page errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);
