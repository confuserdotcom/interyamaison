// Admin smoke (CON-214): the few screens the atelier opens every day, on every pull request, so a
// change that breaks one is caught before it merges instead of by the nightly run the next morning.
// Signs in once as the seeded owner, then checks each page at 1440×900 and again at 390×844
// (the window is resized, so the two-step code is not asked twice in one 30 s window).
// A page fails when it lands on the error screen or the sign-in, logs an error in the browser
// console, has no heading, or scrolls sideways.
//   npm run db:seed-users && node scripts/e2e/admin-smoke.mjs http://localhost:3112
import { readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { freshCode } from "./login.mjs";

const [base] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(base ?? "")) throw new Error("the admin smoke runs against a local server only");
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const started = Date.now();

async function makeOrder() {
  const st = await supabaseStatus();
  if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
  const staff = createClient(st.API_URL, st.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  ok(await staff.auth.signInWithPassword({ email: team.staff.email, password: team.staff.password }));
  const request = ok(await createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } }).rpc("submit_request", { p: { source: "contact", name: "Smoke test", phone: "+212700000001", lang: "fr" } }))[0];
  const number = ok(await staff.rpc("create_quote", { p_client: null, p_request: request.id, p_lines: [{ kind: "item", label: "Arche", qty: 1, unit_c: 255000 }] }));
  const quote = async () => ok(await staff.from("quotes").select("id, version").eq("number", number).single());
  const draft = await quote();
  ok(await staff.rpc("send_quote", { p_id: draft.id, p_version: draft.version, p_channel: "whatsapp" }));
  const sent = await quote();
  ok(await staff.rpc("accept_quote", { p_id: sent.id, p_version: sent.version }));
}

const b = await open(1440, 900);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.owner.email);
await b.fill('input[name="password"]', team.owner.password);
await b.click("[data-login]");
await b.wait("location.pathname === '/admin/mfa'");
await b.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
await b.click("[data-verify]");
check(await b.wait("location.pathname === '/admin'"), "signed in as the owner");

// one order to open: the first one the orders list links to. On a fresh database there is none yet
// (the nightly runs this before the scripts that make orders): make one, as an accepted quote does
const first = `document.querySelector('a[href^="/admin/orders/"]')?.getAttribute('href') ?? null`;
await b.go(`${base}/admin/orders`);
if (!(await b.wait(first, 5000))) {
  await makeOrder();
  await b.go(`${base}/admin/orders`);
  await b.wait(first, 15000);
}
const order = await b.ev(first);
check(!!order, `an order to open (${order})`);

const pages = [["Today", "/admin"], ["Orders", "/admin/orders"], ["One order", order], ["Quotes", "/admin/quotes"], ["Settings", "/admin/settings"]].filter(([, p]) => p);

for (const [w, h, mobile] of [[1440, 900, false], [390, 844, true]]) {
  await b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 3 : 1, mobile });
  for (const [name, path] of pages) {
    const tag = `${w}px ${name}`;
    const before = b.errors.length;
    await b.go(`${base}${path}`);
    await sleep(400);
    const at = await b.ev("location.pathname");
    check(!at.startsWith("/admin/login") && !at.startsWith("/admin/mfa"), `${tag}: stays signed in (${at})`);
    check(!(await b.ev("!!document.querySelector('[data-error-page]')")), `${tag}: no error screen`);
    check(await b.ev("!!document.querySelector('h1')"), `${tag}: has a heading`);
    const sideways = await b.ev("document.documentElement.scrollWidth - innerWidth");
    check(sideways <= 1, `${tag}: no sideways scroll (${sideways}px)`);
    const errs = b.errors.slice(before);
    check(errs.length === 0, `${tag}: no console error${errs.length ? `: ${errs.slice(0, 2).join(" | ")}` : ""}`);
  }
}

console.log(`admin smoke took ${Math.round((Date.now() - started) / 1000)} s`);
b.close(); await sleep(100); process.exit(done());
