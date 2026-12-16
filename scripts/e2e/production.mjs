// Phase 5a: the workshop. Against a local build with a local database, as for clientlink.mjs:
//   npm run db:seed-users && node scripts/e2e/production.mjs http://localhost:3141 390 844
// Staff tick steps on the order page; the order moves by itself; the client's link
// shows the work; the board shows the card, moves it, and turns it red when late.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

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
await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password });
const ok = ({ data, error }) => { if (error) throw error; return data; };

// ---- an accepted order: a backlit arch (7 steps with LED, no anti-fog: 6) and a delivery line
const spec = { room: "bathroom", wall: "cream", shape: "arch", custom: null, width: 60, height: 120, frame: "oak", thickness: "regular",
  glass: "clear", bevel: false, led: "back", tone: "warm", antifog: false, mount: "wall", x: 0, y: 110, qty: 1, ww: 300, wh: 260 };
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: { source: "configurator", name: "Karim Idrissi", phone: `+2126${tail}`, lang: "fr", design: { v: 1, query: "s=arch", spec } } }))[0];
const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
  { kind: "item", label: "Arche rétroéclairée", detail: "60 × 120 cm", qty: 1, unit_c: 280000, design: { v: 1, query: "s=arch", spec } },
  { kind: "delivery", label: "Livraison Oujda", qty: 1, unit_c: 15000 },
] }));
const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));
const q2 = ok(await staff.from("quotes").select("version").eq("id", q.id).single());
const on = ok(await staff.rpc("accept_quote", { p_id: q.id, p_version: q2.version }));
// earliest promise date, so the card is on the board's first page however many test orders pile up
ok(await svc.from("orders").update({ due_on: "2000-01-01" }).eq("number", on));
const token = ok(await staff.rpc("client_link_for", { p_quote: q.id, p_order: null }))[0].token;
const url = `${base}/suivi/${token}`;
const STEPS = ["cut", "frame", "glass", "led", "check", "pack"];

// house rule: 44 px touch targets on phone; the admin kit is 36 px from md up
const screen = async (b, name, scope = ":is(main, [role=main])") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} a[class*=min-h-11], ${scope} input:not([type=hidden]), ${scope} select`)})]
    .filter((e) => e.offsetParent).map((e) => (e.type === "checkbox" || e.type === "radio") && e.closest("label") ? e.closest("label") : e.type === "search" ? e.closest("[data-view-bar] .order-last") ?? e : e).filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32)).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

// ---- staff log in; the board has the order in "À lancer"
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");
// searched by its number: a long section hides its rows past 50, and test orders pile up
await b.go(`${base}/admin/production?q=${on}`);
check(await b.ev(`!!document.querySelector('[data-view-section="confirmed"] [data-card="${on}"]')`), `${tag} board: the new order waits in "À lancer"`);
check(await b.ev(`document.querySelector('tr:has([data-card="${on}"]) [data-progress]')?.dataset.progress`) === "0/6", `${tag} board: 0 of 6 steps`);
await screen(b, "board");
if (process.env.SHOTS) await b.shot(`${process.env.SHOTS}/board-${w}.png`, { full: true });

// ---- the order page: the checklist has exactly the design's steps
await b.go(`${base}/admin/orders/${on}?tab=fabrication`);
check(await b.ev(`[...document.querySelectorAll('[data-work-item="Arche rétroéclairée"] .work-step')].map((e) => e.dataset.step).join()`) === STEPS.join(),
  `${tag} order: the arch's steps follow its design (LED, no anti-fog)`);
check(!(await b.ev(`!!document.querySelector('[data-work-item="Livraison Oujda"]')`)), `${tag} order: no steps for the delivery line`);
await screen(b, "order work card", "[data-work]");

// tap the first step: it turns done and the order is in production
await b.click('.work-step[data-step="cut"]');
check(await b.wait(`document.querySelector('.work-step[data-step="cut"]')?.getAttribute('aria-pressed') === "true"`, 5000), `${tag} order: a tap ticks "Découpe"`);
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "in_production"`, 10000), `${tag} order: the first tick puts it in production`);
await b.tab("historique");
check(await b.wait(`[...document.querySelectorAll('[data-event="step"]')].some((e) => e.textContent.includes('Découpe'))`, 5000), `${tag} order: the history names the step`);
await b.tab("fabrication");

// the client sees it
const c = await open(w, h);
await c.go(url);
check(await c.ev(`document.querySelector('[data-track-stage]')?.dataset.trackStage`) === "in_production", `${tag} client: "en fabrication"`);
check(await c.ev(`document.querySelector('[data-work-step="cut"]')?.dataset.done`) === "1", `${tag} client: the cutting is done`);
check(await c.ev(`document.querySelector('[data-work-step="led"]')?.dataset.done`) === "0", `${tag} client: the LED is still to do`);
check(await c.ev(`document.querySelector('[data-track-work]').innerText.includes('1 étape faite sur 6')`), `${tag} client: 1 of 6 steps`);
check(!(await c.ev(`document.body.innerText.includes(${JSON.stringify(team.staff.name ?? "Atelier Local")})`)), `${tag} client: no staff name`);
await screen(c, "client work");
if (process.env.SHOTS) await c.shot(`${process.env.SHOTS}/track-work-${w}.png`, { full: true });

// change the steps: add anti-fog, then tick everything
await b.click("[data-work-edit]");
check(await b.wait("!!document.querySelector('[data-steps-form]')"), `${tag} order: the steps can be changed`);
await screen(b, "steps form", "[data-steps-form]");
await b.click('[data-steps-form] input[value="antifog"]');
await b.click("[data-steps-form] button.btn:not(.btn-quiet)");
check(await b.wait(`!!document.querySelector('.work-step[data-step="antifog"]')`, 10000), `${tag} order: anti-fog added`);
for (const s of [...STEPS.slice(1), "antifog"]) {
  await b.click(`.work-step[data-step="${s}"]`);
  await b.wait(`document.querySelector('.work-step[data-step="${s}"]')?.getAttribute('aria-pressed') === "true"`, 5000);
}
check(await b.wait(`document.querySelector('[data-work]')?.dataset.work === "7/7"`, 10000), `${tag} order: 7 of 7`);
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "ready"`, 10000), `${tag} order: the last tick makes it ready`);

// untick one: back in production
await b.click('.work-step[data-step="pack"]');
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "in_production"`, 10000), `${tag} order: unticking puts it back in production`);
await c.go(url);
check(await c.ev(`document.querySelector('[data-work-step="pack"]')?.dataset.done`) === "0", `${tag} client: packing shows as to do again`);
check(await c.ev(`document.querySelector('[data-work-step="antifog"]')?.dataset.done`) === "1", `${tag} client: the added anti-fog shows`);

// ---- a workshop photo: a real 2400 × 1800 JPEG through the file input, shrunk on the phone
if (process.env.NO_PHOTOS !== "1") {
  await b.ev(`document.querySelector('[data-photo-step]').value = "led"; document.querySelector('[data-photo-step]').dispatchEvent(new Event('change', { bubbles: true }))`);
  await b.ev(`(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1800;
    const g = c.getContext('2d'); g.fillStyle = '#b08a4f'; g.fillRect(0, 0, 2400, 1800); g.fillStyle = '#dde9ee'; g.fillRect(300, 200, 1800, 1400);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'atelier.jpg', { type: 'image/jpeg' }));
    const i = document.querySelector('[data-photo-input]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  check(await b.wait(`document.querySelector('[data-photos]')?.dataset.photos === "1"`, 20000), `${tag} order: the photo is added`);
  check(await b.wait(`(() => { const i = document.querySelector('[data-photo] img'); return !!i && i.complete && i.naturalWidth === 1600; })()`, 10000), `${tag} order: it shows, shrunk to 1600 px`);
  await b.tab("historique");
  check(await b.wait(`[...document.querySelectorAll('[data-event="photo"]')].length === 1`, 5000), `${tag} order: the history notes the photo`);
  await b.tab("fabrication");
  await screen(b, "photo card", "[data-photos]");
  const ph = ok(await svc.from("order_photos").select("path").eq("order_id", (await svc.from("orders").select("id").eq("number", on).single()).data.id).single());
  check((await fetch(`${st.API_URL}/storage/v1/object/public/work/${ph.path}`)).status >= 400, `${tag} storage: the photo is not public`);
  await c.go(url);
  check(await c.wait(`(() => { const i = document.querySelector('[data-track-photos] img'); return !!i && i.complete && i.naturalWidth > 0; })()`, 10000), `${tag} client: the photo shows on the link`);
  check(await c.ev(`document.querySelector('[data-track-photos] img')?.alt.includes('LED')`), `${tag} client: the photo names its step`);
  if (process.env.SHOTS) await c.shot(`${process.env.SHOTS}/track-photo-${w}.png`, { full: true });
  await b.click("[data-photo-toggle]");
  check(await b.wait(`document.querySelector('[data-photo]')?.dataset.photo === "hidden"`, 10000), `${tag} order: the photo can be hidden from the client`);
  await c.go(url);
  check(!(await c.ev(`!!document.querySelector('[data-track-photos]')`)), `${tag} client: a hidden photo is gone from the link`);
}

// ---- the board: late in red, then moved to "Prêtes"
const o = ok(await svc.from("orders").select("id").eq("number", on).single());
ok(await svc.from("orders").update({ due_on: "2026-01-05" }).eq("id", o.id));
await b.go(`${base}/admin/production?q=${on}`);
check(await b.ev(`document.querySelector('[data-view-section="in_production"] [data-card="${on}"]')?.dataset.late`) === "1", `${tag} board: past its promised date, the card is red`);
check(await b.ev(`document.querySelector('tr:has([data-card="${on}"]) [data-progress]')?.dataset.progress`) === "6/7", `${tag} board: 6 of 7`);
await b.click(`tr:has([data-card="${on}"]) [data-board-move] button`);
check(await b.wait(`!!document.querySelector('[data-view-section="ready"] [data-card="${on}"]')`, 10000), `${tag} board: "Marquer prête" moves it to "Prêtes"`);
check(await b.ev(`!document.querySelector('[data-card="${on}"]')?.dataset.late`), `${tag} board: a ready order is not late`);
await screen(b, "board after move");

check(c.errors.length === 0, `${tag} client: no script errors (${c.errors.join(" | ")})`);
check(b.errors.length === 0, `${tag} admin: no script errors (${b.errors.join(" | ")})`);
c.close();
b.close();
process.exit(done() ? 1 : 0);
