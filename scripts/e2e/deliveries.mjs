// Phase 5b: deliveries. Against a local build with a local database, as for production.mjs:
//   npm run db:seed-users && node scripts/e2e/deliveries.mjs http://localhost:3141 390 844
// A ready order with two mirrors leaves in two trips: one in the van (on its way, signed
// for on the phone, a photo on arrival), one by courier (tracking, cash on delivery held
// by the courier). The deliveries page, the home page, the delivery note and the
// client's link all follow.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const staff = createClient(st.API_URL, st.ANON_KEY, opts);
const staffId = (await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password })).data.user.id;
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- a ready order: two mirrors and a delivery fee, every workshop step ticked
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "contact", name: "Salma Berrada", phone: `+2126${tail}`, lang: "fr" } }))[0];
const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
  { kind: "item", label: "Arche laiton", qty: 1, unit_c: 240000 },
  { kind: "item", label: "Rond sans cadre", qty: 1, unit_c: 120000 },
  { kind: "delivery", label: "Livraison", qty: 1, unit_c: 15000 },
] }));
const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
const order = ok(await staff.from("orders").select("id, agreed_c").eq("number", on).single());
for (const s of ok(await staff.from("production_steps").select("id").eq("order_id", order.id))) ok(await staff.rpc("tick_step", { p_step: s.id, p_done: true }));
const token = ok(await staff.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0].token;
const url = `${base}/suivi/${token}`;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

// house rule: 44 px touch targets on phone; the admin kit is 36 px from md up
const screen = async (b, name, scope = ":is(main, [role=main])") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} a[class*=min-h-11], ${scope} input:not([type=hidden]), ${scope} select`)})]
    .filter((e) => e.offsetParent).map((e) => (e.type === "checkbox" || e.type === "radio" || e.type === "file") && e.closest("label") ? e.closest("label") : e.type === "search" ? e.closest("[data-view-bar] .order-last") ?? e : e).filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.textContent || e.getAttribute("aria-label") || e.name || e.tagName).trim().slice(0, 30) + " " + Math.round(e.getBoundingClientRect().height) + "px"${process.env.DEBUG ? ' + " " + e.className' : ""})`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall on phone, 32px+ on desktop (${small.join(", ")})`);
};
const statusOf = (b) => b.ev(`document.querySelector('[data-order-status]')?.dataset.orderStatus`);
const setValue = (b, sel, v) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);

// ---- staff log in; the ready order waits on the deliveries page
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");
// searched by its number: a long section hides its rows past 50, and test orders pile up
await b.go(`${base}/admin/deliveries?q=${on}`);
check(await b.ev(`!!document.querySelector('[data-view-section="ready"] [data-waiting="${on}"]')`), `${tag} deliveries: the ready order waits in "Prêtes, à livrer"`);
// desk: the sidebar marks it; phone: Livraisons lives in the Plus drawer, so the sidebar is not drawn
check(await b.ev(`(() => { const s = document.querySelector('nav[data-nav="side"]'); return !s || s.querySelector('[aria-current="page"]')?.getAttribute('href') === "/admin/deliveries"; })()`), `${tag} deliveries: Livraisons is current in the menu`);
await screen(b, "deliveries page (waiting)");
await b.click(`tr:has([data-waiting="${on}"]) [data-plan-delivery]`);
check(await b.wait(`location.pathname === "/admin/orders/${on}"`, 10000), `${tag} deliveries: "Prévoir la livraison" opens the order`);
check(await statusOf(b) === "ready", `${tag} order: it is ready`);

// ---- trip 1: the van, today, morning, with fitting, only the arch
await b.click("[data-delivery-new]");
check(await b.wait(`!!document.querySelector('[data-delivery-form="new"]')`), `${tag} order: the delivery form opens`);
check(await b.ev(`document.querySelector('[data-delivery-form] input[name="mode"][value="van"]').checked`), `${tag} order: the van is the default for Oujda`);
check(await b.ev(`document.querySelectorAll('[data-delivery-form] input[name="items"]').length`) === 2, `${tag} order: both mirrors can be picked`);
await screen(b, "delivery form (van)", "[data-delivery-form]");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/delivery-form-van-${w}.png`, { full: true });
await setValue(b, '[data-delivery-form] input[name="planned_on"]', today);
await setValue(b, '[data-delivery-form] select[name="slot"]', "morning");
await setValue(b, '[data-delivery-form] select[name="driver_id"]', staffId);
await b.click('[data-delivery-form] input[name="install"]');
await b.fill('[data-delivery-form] input[name="address"]', "Rue des Orangers, quartier Lazaret");
// the round mirror goes another time
await b.click('[data-delivery-form] input[data-item="Rond sans cadre"]');
await b.click("[data-delivery-save]");
check(await b.wait(`document.querySelectorAll('[data-delivery="planned"]').length === 1`, 10000), `${tag} order: the van trip is planned`);
check(await b.ev(`document.querySelector('[data-delivery="planned"]').innerText.includes('avec pose')`), `${tag} order: it says with fitting`);
await screen(b, "delivery card", "[data-deliveries]");
await b.tab("historique");
check(await b.wait(`[...document.querySelectorAll('[data-event="delivery"]')].some((e) => e.innerText.includes('prévu une livraison'))`, 5000), `${tag} order: the history notes the plan`);
await b.tab("livraison");

// ---- trip 2 by courier, then cancelled and planned again
const courierTrip = async () => {
  await b.click("[data-delivery-new]");
  await b.wait(`!!document.querySelector('[data-delivery-form="new"]')`);
  await b.click('[data-delivery-form] input[name="mode"][value="courier"]');
  check(await b.wait(`!!document.querySelector('[data-delivery-form] input[name="courier"]')`), `${tag} order: a courier has its own fields`);
  check(!(await b.ev(`!!document.querySelector('[data-delivery-form] select[name="slot"]')`)), `${tag} order: no time of day for a courier`);
  check(await b.ev(`document.querySelectorAll('[data-delivery-form] input[name="items"]').length`) === 0, `${tag} order: only the round mirror is left, no picking`);
  await b.fill('[data-delivery-form] input[name="courier"]', "Amana");
  await b.fill('[data-delivery-form] input[name="tracking"]', "AM123456789MA");
  await b.fill('[data-delivery-form] input[name="tracking_url"]', "https://example.com/suivi?n=AM123456789MA");
  await b.fill('[data-delivery-form] input[name="city"]', "Casablanca");
  await screen(b, "delivery form (courier)", "[data-delivery-form]");
  if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/delivery-form-courier-${w}.png`, { full: true });
  await b.click("[data-delivery-save]");
};
await courierTrip();
check(await b.wait(`document.querySelectorAll('[data-delivery="planned"]').length === 2`, 10000), `${tag} order: the courier trip is planned`);
check(!(await b.ev(`!!document.querySelector('[data-delivery-new]')`)), `${tag} order: every mirror has a trip, nothing more to plan`);
const cod = await b.ev(`[...document.querySelectorAll('[data-delivery-mode="courier"]')].at(-1).innerText`);
check(cod.includes("à encaisser"), `${tag} order: the courier collects what's left to pay`);
await b.click('[data-delivery-mode="courier"] [data-delivery-cancel]');
await b.click("[data-delivery-cancel-yes]");
check(await b.wait(`!document.querySelector('[data-delivery-mode="courier"][data-delivery="planned"]')`, 10000), `${tag} order: the courier trip is cancelled`);
check(await b.wait(`!!document.querySelector('[data-delivery-new]')`, 5000), `${tag} order: its mirror can be planned again`);
await courierTrip();
check(await b.wait(`document.querySelectorAll('[data-delivery="planned"]').length === 2`, 10000), `${tag} order: planned again`);

// ---- the home page and the deliveries page
await b.go(`${base}/admin`);
check(await b.ev(`!!document.querySelector('[data-today-delivery="${on}"]')`), `${tag} home: today's van trip is listed`);
await b.go(`${base}/admin/deliveries?q=${on}`);
check(await b.ev(`!!document.querySelector('[data-view-section="today"] [data-delivery-card="${on}"]')`), `${tag} deliveries: the van trip is under "Aujourd'hui"`);
check(await b.ev(`!!document.querySelector('[data-view-section="undated"] [data-delivery-card="${on}"]')`), `${tag} deliveries: the courier trip has no date yet`);
check(!(await b.ev(`!!document.querySelector('[data-waiting="${on}"]')`)), `${tag} deliveries: no longer waiting to be planned`);
await screen(b, "deliveries page");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/deliveries-${w}.png`, { full: true });
await b.go(`${base}/admin/deliveries?qui=courier`);
check(await b.wait(`new URLSearchParams(location.search).get("f") === "mode:courier"`, 8000) && await b.wait(`!document.querySelector('[data-view-section="today"] [data-delivery-card="${on}"]')`, 8000), `${tag} deliveries: the couriers filter hides the van`);
await b.go(`${base}/admin/deliveries?q=${on}`);
await b.click(`[data-view-section="today"] tr:has([data-delivery-card="${on}"]) [data-quick-out]`);
check(await b.wait(`document.querySelector('[data-view-section="today"] [data-delivery-card="${on}"]')?.dataset.delivery === "out"`, 10000), `${tag} deliveries: "En route" sends the van`);

// the client sees it on its way
const c = await open(w, h);
await c.go(url);
check(await c.ev(`document.querySelector('[data-track-stage]')?.dataset.trackStage`) === "out_for_delivery", `${tag} client: "en livraison"`);
check(await c.ev(`document.querySelector('[data-track-delivery]')?.dataset.trackDelivery`) === "2", `${tag} client: two trips shown`);
check(await c.ev(`document.querySelector('[data-track-parcel]')?.href`) === "https://example.com/suivi?n=AM123456789MA", `${tag} client: a button to the courier's tracking page`);
const seen = await c.ev("document.body.innerText");
check(!seen.includes("Orangers") && !seen.includes(team.staff.name ?? "Atelier Local"), `${tag} client: no address, no driver's name`);
await screen(c, "client delivery");
if (process.env.SHOTS) await c.shot(`${process.env.SHOTS}/track-delivery-${w}.png`, { full: true });

// ---- the van arrives: a photo, then the client signs with a finger
await b.go(`${base}/admin/orders/${on}?tab=livraison`);
check(await statusOf(b) === "out_for_delivery", `${tag} order: "en livraison"`);
await b.ev(`(async () => {
  const c = document.createElement('canvas'); c.width = 2000; c.height = 1500;
  const g = c.getContext('2d'); g.fillStyle = '#c9b48f'; g.fillRect(0, 0, 2000, 1500);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'pose.jpg', { type: 'image/jpeg' }));
  const i = document.querySelector('[data-delivery-mode="van"] [data-delivery-photo-input]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
})()`);
// the upload runs in the page: let it finish, then look on the Fabrication tab, where the photos live
await sleep(800);
await b.wait(`!document.querySelector('[data-delivery-mode="van"] [data-delivery-photo].is-busy')`, 20000);
let photoIn = false;
for (let i = 0; i < 5 && !photoIn; i++) {
  await b.go(`${base}/admin/orders/${on}?tab=fabrication`);
  photoIn = await b.ev(`document.querySelector('[data-photos]')?.dataset.photos === "1"`);
}
check(photoIn, `${tag} order: the arrival photo joins the order's photos`);
await b.go(`${base}/admin/orders/${on}?tab=livraison`);
await b.click('[data-delivery-mode="van"] [data-delivery-done]');
check(await b.wait(`!!document.querySelector('[data-sign-pad]')`), `${tag} order: "Livrée" opens the signature pad`);
check(await b.ev(`document.querySelector('[data-sign-ok]').disabled`), `${tag} order: no signature yet, the signed button waits`);
await screen(b, "signature", "[data-sign]");
await b.fill("[data-sign-name]", "Salma");
const pad = await b.ev(`(() => { const e = document.querySelector('[data-sign-pad]'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
await b.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pad.x + 30, y: pad.y + pad.h / 2, button: "left", buttons: 1, clickCount: 1 });
for (let i = 1; i <= 12; i++) {
  await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pad.x + 30 + i * (pad.w - 60) / 12, y: pad.y + pad.h / 2 + Math.sin(i) * 30, button: "left", buttons: 1 });
}
await b.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pad.x + pad.w - 30, y: pad.y + pad.h / 2, button: "left", buttons: 0, clickCount: 1 });
await sleep(200);
check(await b.ev(`!document.querySelector('[data-sign-ok]').disabled`), `${tag} order: drawing enables "Livrée, avec la signature"`);
await b.click("[data-sign-ok]");
check(await b.wait(`!!document.querySelector('[data-delivery-mode="van"][data-delivery="delivered"]')`, 15000), `${tag} order: the van trip is delivered`);
check(await b.wait(`(() => { const i = document.querySelector('[data-delivery-mode="van"] img.signature'); return !!i && i.complete && i.naturalWidth > 0; })()`, 10000), `${tag} order: the signature shows`);
check(await b.ev(`document.querySelector('[data-delivery-mode="van"]').innerText.includes('Signé par Salma')`), `${tag} order: it names who signed`);
check(await statusOf(b) === "out_for_delivery", `${tag} order: one mirror is still to come, so not delivered yet`);

// ---- the delivery note
const note = await b.ev(`(async () => { const id = document.querySelector('[data-delivery-mode="van"] [data-delivery-note]').getAttribute('href'); const r = await fetch(id); const t = await r.arrayBuffer(); return { type: r.headers.get('content-type'), head: String.fromCharCode(...new Uint8Array(t.slice(0, 5))), size: t.byteLength }; })()`);
check(note?.type === "application/pdf" && note.head === "%PDF-" && note.size > 5000, `${tag} order: the delivery note is a PDF (${JSON.stringify(note)})`);

// ---- the courier: handed over, then received; the cash is held by the courier
await b.click('[data-delivery-mode="courier"][data-delivery="planned"] [data-delivery-out]');
check(await b.wait(`!!document.querySelector('[data-delivery-mode="courier"][data-delivery="out"]')`, 10000), `${tag} order: handed to the courier`);
await b.click('[data-delivery-mode="courier"][data-delivery="out"] [data-delivery-done]');
await b.click("[data-delivery-done-yes]");
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "delivered"`, 15000), `${tag} order: every mirror arrived, the order is delivered`);
check(await b.ev(`!!document.querySelector('[data-paid]') === document.querySelector('[data-step-summary]').textContent.includes('Payée')`), `${tag} order: the last step says "Payée" only once it is`);
await b.tab("paiements");
check(await b.wait(`[...document.querySelectorAll('[data-payment]')].some((e) => e.innerText.includes('Chez le coursier'))`, 5000), `${tag} order: the courier's cash is noted as held by the courier`);
await screen(b, "order delivered");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/order-delivered-${w}.png`, { full: true });

// the client: delivered, the arrival photo, no signature
await c.go(url);
check(await c.ev(`document.querySelector('[data-track-stage]')?.dataset.trackStage`) === "delivered", `${tag} client: "livrée"`);
check(await c.ev(`[...document.querySelectorAll('[data-trip]')].every((e) => e.dataset.trip === "delivered")`), `${tag} client: both trips delivered`);
check(!(await c.ev(`!!document.querySelector('[data-track-parcel]')`)), `${tag} client: no tracking button once delivered`);
check(await c.wait(`(() => { const i = [...document.querySelectorAll('[data-track-photos] img')].find((x) => x.alt.includes('livraison')); return !!i && i.complete && i.naturalWidth > 0; })()`, 10000), `${tag} client: the arrival photo shows`);
const sig = ok(await svc.from("deliveries").select("signature_path").eq("order_id", order.id).eq("mode", "van").single()).signature_path;
check(!!sig && !(await c.ev(`document.documentElement.innerHTML.includes(${JSON.stringify(sig.split("/").pop())})`)), `${tag} client: the signature is never sent to the client`);
await screen(c, "client delivered");

check(c.errors.length === 0, `${tag} client: no script errors (${c.errors.join(" | ")})`);
check(b.errors.length === 0, `${tag} admin: no script errors (${b.errors.join(" | ")})`);
c.close();
b.close();
process.exit(done() ? 1 : 0);
