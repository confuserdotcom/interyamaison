// Phase 4: the client's private link (/suivi), against a local build with a local
// database and test CMI values (never real keys), as for paylinks.mjs. Build with the
// address the test opens, or the link points at the live site:
//   NEXT_PUBLIC_SITE_URL=http://localhost:3141 npx next build && npx next start -p 3141
//   npm run db:seed-users && node scripts/e2e/clientlink.mjs http://localhost:3141 390 844
// The client's side is a fresh browser with no login, the way the client opens it.
import { supabaseStatus } from "../db/local-status.mjs";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";
import { confirmStep, pickMore, pickStep, sendLink } from "./record.mjs";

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

// ---- a configurator request with its design, and a sent quote of 2 550 MAD (50 % deposit)
const spec = { room: "living", wall: "cream", shape: "arch", custom: null, width: 80, height: 160, frame: "brass", thickness: "regular",
  glass: "clear", bevel: false, led: "back", tone: "warm", antifog: false, mount: "wall", x: 0, y: 100, qty: 1, ww: 400, wh: 270 };
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const r = ok(await svc.rpc("submit_request", { p: {
  source: "configurator", name: "Yasmine Tazi", phone: `+2126${tail}`, lang: "fr", design: { v: 1, query: "s=arch&w=80&h=160", spec },
} }))[0];
const qn = ok(await staff.rpc("create_quote", { p_client: null, p_request: r.id, p_lines: [
  { kind: "item", label: "Miroir arche sur mesure", detail: "Dimensions : 80 × 160 cm", qty: 1, unit_c: 240000 },
  { kind: "delivery", label: "Livraison Oujda", qty: 1, unit_c: 15000 },
] }));
const q = ok(await staff.from("quotes").select("id, version").eq("number", qn).single());
ok(await staff.rpc("send_quote", { p_id: q.id, p_version: q.version, p_channel: "whatsapp" }));

const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} button, ${scope} a.btn, ${scope} input:not([type=hidden]), ${scope} select`)})]
    .filter((e) => e.offsetParent).filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const stage = (b) => b.ev(`document.querySelector('[data-track-stage]')?.dataset.trackStage ?? null`);

// ---- the team: the quote page gives the link
const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.staff.email);
await b.fill('input[name="password"]', team.staff.password);
await b.click("[data-login]");
await b.wait("!location.pathname.startsWith('/admin/login')");
await b.go(`${base}/admin/quotes/${qn}`);
check(await b.wait("!!document.querySelector('[data-quote-track]')"), `${tag} quote: the client's link is on the sent quote`);
await pickMore(b, "Lien de suivi du client");
await b.wait("!!document.querySelector('[data-client-link]')");
const url = await b.ev(`document.querySelector('[data-client-link-url]')?.value`);
check(/\/suivi\/[0-9a-f]{64}$/.test(url ?? ""), `${tag} quote: a long secret link (${url?.slice(0, 36)}…)`);
// The link's origin is NEXT_PUBLIC_SITE_URL, fixed at build time (lib/site.ts). Built without it,
// the link points at the live site, and every client check below would silently test production
// (CON-358). Stop here with the fix instead of a page of unrelated failures.
if (url && new URL(url).origin !== new URL(base).origin) {
  console.error(`STOP ${tag}: the link opens ${new URL(url).origin}, not ${new URL(base).origin}.
  Rebuild with the test's address: NEXT_PUBLIC_SITE_URL=${new URL(base).origin} npx next build`);
  process.exit(1);
}
check(!(await b.ev("!!document.querySelector('[data-client-link-reset]')")), `${tag} quote: staff can't replace the link (manager only)`);
await screen(b, "quote link card", "[data-client-link]");
const token = url.split("/").pop();

// ---- the client opens it
const c = await open(w, h);
await c.go(url);
check(await c.ev(`document.querySelector('[data-track-state]')?.dataset.trackState`) === "open", `${tag} client: the page opens without a login`);
check(await stage(c) === "quoted", `${tag} client: stage "devis envoyé"`);
check(await c.ev(`document.querySelector('[data-track-total]')?.dataset.trackTotal`) === "255000", `${tag} client: the quote total`);
check(await c.ev(`document.body.innerText.includes('Bonjour Yasmine') && !document.body.innerText.includes('Tazi')`), `${tag} client: first name only`);
check(!(await c.ev(`document.body.innerText.includes(${JSON.stringify(team.staff.name ?? "Atelier Local")})`)), `${tag} client: no staff name`);
check(await c.ev(`!!document.querySelector('.track-pic path') && document.body.innerText.includes('80 × 160 cm')`), `${tag} client: the mirror is drawn with its size`);
check(!(await c.ev(`document.body.innerText.includes("undefined")`)), `${tag} client: no blank value on the page`);
check(!(await c.ev(`[...document.scripts].some((s) => /insights|analytics/.test(s.src))`)), `${tag} client: no analytics carries the link away`);
const head = await fetch(url);
check(head.headers.get("referrer-policy") === "no-referrer" && /noindex/.test(head.headers.get("x-robots-tag") ?? "") && head.headers.get("cache-control") === "no-store",
  `${tag} client: no referrer, not indexed, not cached`);
const pdf = await fetch(`${url}/devis`);
const pdfHead = new TextDecoder().decode((await pdf.arrayBuffer()).slice(0, 5));
check(pdf.headers.get("content-type") === "application/pdf" && pdfHead === "%PDF-", `${tag} client: the quote downloads as a PDF`);
check((await fetch(`${base}/suivi/${"0".repeat(64)}`)).status === 404, `${tag} client: a wrong link is a 404`);
check((await fetch(`${base}/suivi/${"0".repeat(64)}/devis`)).status === 404, `${tag} client: a wrong link gives no PDF`);
await screen(c, "client quote");
if (process.env.SHOTS) await c.shot(`${process.env.SHOTS}/track-quote-${w}.png`, { full: true });

// ---- the client accepts: two taps
await c.click("[data-track-accept]");
check(await c.wait("!!document.querySelector('[data-track-confirm]')"), `${tag} client: accept asks to confirm`);
check(await c.ev(`document.querySelector('[data-track-confirm-go]')?.textContent.includes('2')`), `${tag} client: the confirmation says the amount`);
await screen(c, "client confirm");
await c.click("[data-track-confirm-go]");
check(await c.wait("!!document.querySelector('[data-track-ok]')", 15000), `${tag} client: thanked for accepting`);
check(await stage(c) === "confirmed", `${tag} client: stage "commande confirmée"`);
check(!(await c.ev("!!document.querySelector('[data-track-accept]')")), `${tag} client: no second accept`);
check(await c.ev(`document.querySelector('[data-track-left]')?.dataset.trackLeft`) === "255000", `${tag} client: everything left to pay`);
check(await c.ev(`!!document.querySelector('[data-track-pay] button')?.textContent.includes('acompte')`), `${tag} client: a button to pay the deposit by card`);
await screen(c, "client order");
if (process.env.SHOTS) await c.shot(`${process.env.SHOTS}/track-order-${w}.png`, { full: true });

const order = ok(await svc.from("orders").select("id, number").eq("quote_id", q.id).single());
const ev = ok(await svc.from("order_events").select("meta").eq("order_id", order.id).eq("kind", "created").single());
check(ev.meta?.by === "client", `${tag} order: made by the client's tap`);

// ---- the team sees it, sends the link, and moves a step
await b.go(`${base}/admin/orders/${order.number}`);
check(await b.ev(`document.querySelector('[data-record-facts] a[href=${JSON.stringify(url)}]') !== null`), `${tag} order: the client's link is in the facts`);
check(decodeURIComponent((await sendLink(b, "lien de suivi")) ?? "").includes(url), `${tag} order: the WhatsApp message carries the link`);
await pickMore(b, "Lien de suivi du client");
check(await b.wait("!!document.querySelector('[data-client-link]')"), `${tag} order: "…" opens the link's card`);
await screen(b, "order link card", "[data-client-link]");
await b.tab("historique");
check(await b.wait(`[...document.querySelectorAll('[data-event="created"]')].some((e) => e.textContent.includes('Le client') && e.textContent.includes('lien de suivi'))`), `${tag} order: the timeline says the client accepted on the link`);
await pickStep(b, "En fabrication");
await confirmStep(b);
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "in_production"`, 10000), `${tag} order: in production`);

// the client's open page catches up by itself (it reads again every minute); at 390 we just reload
if (w >= 1000) {
  check(await c.wait(`document.querySelector('[data-track-stage]')?.dataset.trackStage === "in_production"`, 75000), `${tag} client: the step shows within a minute, without reloading`);
} else {
  await c.go(url);
  check(await stage(c) === "in_production", `${tag} client: the step shows`);
}
check(await c.ev(`!!document.querySelector('[data-step="in_production"] time')`), `${tag} client: the step has its date`);

// ---- pay by card: CMI's own page is reached through our pay page
await c.click("[data-track-pay] button");
check(await c.wait("location.pathname.startsWith('/payer/')", 15000), `${tag} client: the card button leads to the pay page`);
check(await c.ev(`document.querySelector('[data-pay-amount]')?.dataset.payAmount`) === "127500", `${tag} client: paying the deposit, 1 275 MAD`);
const payToken = (await c.url()).split("/").pop().split("?")[0];
await c.go(url);
await c.click("[data-track-pay] button");
await c.wait("location.pathname.startsWith('/payer/')", 15000);
check((await c.url()).includes(payToken), `${tag} client: tapping again opens the same payment link`);

// ---- closed after its time: only the number and the contact
ok(await svc.from("client_links").update({ expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("token", token));
await c.go(url);
check(await c.ev(`document.querySelector('[data-track-state]')?.dataset.trackState`) === "expired", `${tag} client: an expired link says so`);
check(!(await c.ev("!!document.querySelector('[data-track-money], [data-track-quote]')")), `${tag} client: and shows nothing else`);
await screen(c, "client expired");
check(c.errors.length === 0, `${tag} client: no script errors (${c.errors.join(" | ")})`);
check(b.errors.length === 0, `${tag} admin: no script errors (${b.errors.join(" | ")})`);
c.close();
b.close();
process.exit(done() ? 1 : 0);
