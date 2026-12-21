// CON-384: the order path under load, against a local production build and the LOCAL database only.
// Vercel allows load tests only on Enterprise with prior approval (docs/runbooks/load.md §3), so this
// proves our code, the database rules and the limits; not Vercel's or Supabase's cloud capacity.
//
//   source <env with the local Supabase URL and service key>   # never a remote one: the script refuses
//   npx next build && npx next start -p 3160
//   node scripts/load/order.mjs http://localhost:3160
//
// Every order and quote request it makes is named "Load test …" and deleted at the end (count checked).
// It never computes a price: it compares what the server answered with what the database stored.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const base = process.argv[2] ?? "http://localhost:3160";
const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const local = (u) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(u);
if (!local(base) || !local(dbUrl)) { console.error("refusing: the site and the database must both be local"); process.exit(2); }
const sb = createClient(dbUrl, process.env.SUPABASE_SERVICE_ROLE_KEY);
const NAME = "Load test";

// the server actions' ids come from the build this server runs
const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node;
const actionId = (name, file) => Object.entries(manifest).find(([, v]) => v.exportedName === name && v.filename === file)?.[0];
const PLACE = actionId("placeOrder", "app/[lang]/commande/actions.ts");
const REQUEST = actionId("sendRequest", "app/actions/request.ts");
if (!PLACE || !REQUEST) { console.error("server actions not found in .next: build first"); process.exit(2); }

/** one visitor: an address and the browser key the server gives it (the iy_dev cookie) */
const visitor = (ip = `10.${rnd()}.${rnd()}.${rnd()}`) => ({ ip, cookie: "" });
const rnd = () => Math.floor(Math.random() * 254) + 1;

async function act(v, page, id, arg) {
  const t = performance.now();
  try {
    const r = await fetch(base + page, {
      method: "POST",
      headers: { "Next-Action": id, "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component", "x-forwarded-for": v.ip, ...(v.cookie ? { cookie: v.cookie } : {}) },
      body: JSON.stringify([arg]),
    });
    const set = r.headers.get("set-cookie")?.match(/iy_dev=[^;]+/)?.[0];
    if (set) v.cookie = set;
    const text = await r.text();
    const line = text.split("\n").map((l) => l.replace(/^\d+:/, "")).find((l) => l.includes('"ok":'));
    return { ms: performance.now() - t, status: r.status, out: line ? JSON.parse(line) : null };
  } catch (e) {
    return { ms: performance.now() - t, status: 0, out: null, err: String(e) };
  }
}

const LINE = { id: "l1", kind: "product", slug: "miroir-organique-laiton", variant: "60x90", title: "Miroir", detail: "60 × 90 cm", qty: 1, unit: 1, estimate: false, madeToOrder: false, fragile: false };
let PAY = "cod";
const order = (n, key = randomUUID()) => ({
  lines: [LINE], name: `${NAME} ${n}`, phone: `06${String(10000000 + n).slice(-8)}`, city: "Oujda", zone: "oujda", payment: PAY, lang: "fr", key,
});
const quote = (n) => ({ name: `${NAME} ${n}`, phone: `07${String(10000000 + n).slice(-8)}`, message: "Un miroir arche, test de charge", consent: true, openMs: 9000 });

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]) : 0; };
const results = [];
const placed = new Map(); // ref -> the total the server answered
let seq = 0;

/** n visitors at once, each sending `each` orders in a row */
async function phase(label, { users, each = 1, sameIp, pause = 0, kind = "order" }) {
  const ip = sameIp ? `10.99.${rnd()}.${rnd()}` : undefined;
  const runs = await Promise.all(Array.from({ length: users }, async (_, u) => {
    if (pause) await new Promise((r) => setTimeout(r, (pause * u) / users));
    const v = visitor(ip);
    const out = [];
    for (let i = 0; i < each; i++) {
      const n = ++seq;
      const r = kind === "order" ? await act(v, "/fr/commande", PLACE, order(n)) : await act(v, "/fr/configurateur", REQUEST, quote(n));
      if (r.out?.ok && r.out.ref) placed.set(r.out.ref, r.out.totals?.total);
      out.push(r);
    }
    return out;
  }));
  const all = runs.flat();
  const ok = all.filter((r) => r.out?.ok).length, rate = all.filter((r) => r.out?.errors?.rate || r.out?.error === "rate").length;
  const other = all.length - ok - rate;
  const row = { label, sent: all.length, ok, refused: rate, errors: other, p50: pct(all.map((r) => r.ms), 50), p95: pct(all.map((r) => r.ms), 95), p99: pct(all.map((r) => r.ms), 99) };
  results.push(row);
  console.log(JSON.stringify(row));
  if (other) console.log("  first error:", JSON.stringify(all.find((r) => !r.out?.ok && !r.out?.errors?.rate && r.out?.error !== "rate")).slice(0, 300));
  return row;
}

/** connections the database holds right now (local Docker only) */
const connections = () => {
  try { return Number(execFileSync("docker", ["exec", "supabase_db_site", "psql", "-U", "postgres", "-Atc", "select count(*) from pg_stat_activity where backend_type = 'client backend'"]).toString().trim()); } catch { return null; }
};

const failures = [];
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures.push(msg); };

// a clean hour for the limits this run measures (local database only)
await sb.from("rate_limits").delete().or("key.like.order:%,key.like.request:%");

// the first payment the shop's settings accept for this piece (a made-to-order piece is never cash on delivery)
for (const id of ["cod", "transfer", "cashplus", "wafacash", "showroom"]) {
  PAY = id;
  const r = await act(visitor(), "/fr/commande", PLACE, order(++seq));
  if (r.out?.ok) { placed.set(r.out.ref, r.out.totals?.total); break; }
  if (!r.out?.errors?.payment) { console.error("probe order failed:", JSON.stringify(r).slice(0, 300)); process.exit(1); }
}
console.log(`payment used: ${PAY}`);

let peakConn = 0;
const sampler = setInterval(() => { const c = connections(); if (c != null) peakConn = Math.max(peakConn, c); }, 250);

const spike = await phase("spike: 50 visitors order at the same moment", { users: 50 });
check(spike.ok === 50, "spike: all 50 orders stored");
await phase("ramp: 10 visitors", { users: 10 });
await phase("ramp: 20 visitors", { users: 20 });
const ramp40 = await phase("ramp: 40 visitors", { users: 40 });
check(ramp40.errors === 0, "ramp: no errors at 40 visitors at once");
const sustained = await phase("sustained: 100 orders spread over 50 s (2× the peak minute, held)", { users: 100, pause: 50000 });
check(sustained.ok === 100, "sustained: all 100 stored");

// the same order sent twice at once, as after a dropped answer (CON-393)
const doubles = await Promise.all(Array.from({ length: 20 }, async () => {
  const v = visitor(), n = ++seq, o = order(n);
  const [a, b] = await Promise.all([act(v, "/fr/commande", PLACE, o), act(v, "/fr/commande", PLACE, o)]);
  if (a.out?.ref) placed.set(a.out.ref, a.out.totals?.total);
  return { name: o.name, a: a.out?.ref, b: b.out?.ref };
}));
check(doubles.every((d) => d.a && d.a === d.b), `doubles: each pair answered with the same order (${doubles.filter((d) => d.a && d.a === d.b).length} of 20)`);

// many phones behind one mobile address (CON-394): 6 browsers, 5 orders each, then a 31st on that address
const cgnat = await phase("one address, 6 browsers, 5 orders each", { users: 6, each: 5, sameIp: true });
check(cgnat.ok === 30, `one address: all 30 orders from 6 browsers stored (${cgnat.ok})`);

// past the site-wide cap (300 an hour): refused with the "too many" answer, not an error
const cap = await phase("past the site-wide cap", { users: 60 });
check(cap.refused > 0 && cap.errors === 0, `site-wide cap: the overflow is refused cleanly (${cap.refused} refused, ${cap.errors} errors)`);

const quotes = await phase("quote requests: 30 at once", { users: 30, kind: "quote" });
check(quotes.ok === 30, `quotes: all 30 stored (${quotes.ok})`);
clearInterval(sampler);

// business checks: every answered order is in the database once, at the total the server answered
const { data: rows } = await sb.from("shop_orders").select("ref, customer_name, total_c").like("customer_name", `${NAME}%`);
const byName = new Map();
for (const r of rows) byName.set(r.customer_name, (byName.get(r.customer_name) ?? 0) + 1);
check([...placed.keys()].every((ref) => rows.some((r) => r.ref === ref)), `no order lost: all ${placed.size} answered orders are stored`);
check([...byName.values()].every((c) => c === 1), `no order doubled: ${rows.length} rows, ${byName.size} names`);
check(rows.every((r) => placed.get(r.ref) == null || Math.round(placed.get(r.ref) * 100) === r.total_c), "every stored total equals the total the server answered");
check(new Set(rows.map((r) => r.total_c)).size === 1, `the same cart was priced the same every time (${[...new Set(rows.map((r) => r.total_c))].join(", ")} centimes)`);
console.log(`database: peak ${peakConn} client connections during the run`);

// clean up: every test row goes, then the count is checked
await sb.from("shop_orders").delete().like("customer_name", `${NAME}%`);
// quote requests hang off a client row named like the test (submit_request makes both)
const { data: cls } = await sb.from("clients").select("id").like("name", `${NAME}%`);
const ids = (cls ?? []).map((c) => c.id);
if (ids.length) {
  const del = await sb.from("requests").delete().in("client_id", ids);
  if (del.error) console.log("  requests clean-up:", del.error.message);
  const delC = await sb.from("clients").delete().in("id", ids);
  if (delC.error) console.log("  clients clean-up:", delC.error.message);
}
// the run's counters go too, so the local db tests that run next start under every limit
await sb.from("rate_limits").delete().or("key.like.order:%,key.like.request:%");
const { count: leftK } = await sb.from("rate_limits").select("key", { count: "exact", head: true }).or("key.like.order:%,key.like.request:%");
const { count: leftO } = await sb.from("shop_orders").select("id", { count: "exact", head: true }).like("customer_name", `${NAME}%`);
const { count: leftR } = await sb.from("clients").select("id", { count: "exact", head: true }).like("name", `${NAME}%`);
check(leftO === 0 && leftR === 0 && leftK === 0, `clean-up: ${leftO} orders, ${leftR} request clients and ${leftK} rate counters left`);

console.log(failures.length ? `${failures.length} FAILED` : "ALL PASSED");
process.exit(failures.length ? 1 : 0);
