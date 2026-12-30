// An order made in the studio keeps the whole design (CON-20, ADR 0025), with real clicks, against
// a local build and the local database:
//   npm run db:seed-users && node scripts/e2e/design-order.mjs http://localhost:3112 1440 900
// A client puts a mirror and a neon on one wall (its own room, size and placement), orders both and
// pays by transfer. In the admin, "Ouvrir en 3D" on each piece opens the same wall with that piece
// in hand; so does the atelier order made from it. An order from before CON-20 still opens its piece.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = +W, h = +H, tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

// the local database only: this script writes rows
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("design-order e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const neon = "type=neon&text=Interya&font=script&color=warm&w=90&backing=clear&x=110&y=160";
const wall = `r=salon&c=sage&st=riad&s=round&w=90&f=silver&t=regular&g=bronze&l=back&k=warm&m=wall&x=-60&y=110&ww=420&wh=290&more=${encodeURIComponent(neon)}`;

/** what the studio shows once it has settled: its address as sorted pieces, so order in the list does not count */
async function shown(b) {
  let last = "";
  for (let i = 0; i < 40; i++) {
    const s = await b.ev("location.search.slice(1)");
    if (s && s === last && (await b.ev("!!document.querySelector('[data-price]')"))) break;
    last = s;
    await sleep(400);
  }
  const q = new URLSearchParams(last);
  const own = new URLSearchParams([...q].filter(([k]) => k !== "more")), room = new URLSearchParams();
  for (const k of ["r", "c", "fl", "dc", "st", "ww", "wh"]) if (own.has(k)) { room.set(k, own.get(k)); own.delete(k); }
  return { room: room.toString(), hand: own.get("type") ?? "mirror", pieces: [own.toString(), ...q.getAll("more")].sort() };
}
const same = (a, b) => a.room === b.room && JSON.stringify(a.pieces) === JSON.stringify(b.pieces);

// ---- the client designs and orders the wall
const b = await open(w, h);
await b.go(`${base}/fr/configurateur?${wall}`);
check(await b.wait("+document.querySelector('[data-wall-pieces]')?.dataset.wallPieces === 2", 20000), `${tag} studio: two pieces on the wall`);
const made = await shown(b);
check(made.pieces.length === 2 && made.room.includes("r=salon") && made.room.includes("ww=420"), `${tag} studio: the wall is the one asked for (${made.room})`);
const price = await b.ev("+document.querySelector('[data-price]').dataset.price");
// on a phone the 3D view stays pinned over the middle of the screen: press the button directly
await b.ev("document.querySelector('.studio-actions .btn').click()");
check(await b.wait("JSON.parse(localStorage.getItem('interya-cart-v1') || '[]').length === 2", 5000), `${tag} cart: one line per piece`);
await b.go(`${base}/fr/commande`);
check(await b.wait("!!document.querySelector('input[name=name]')", 15000), `${tag} checkout: opens`);
await b.fill("input[name=name]", `Design ${w}`);
await b.fill("input[name=phone]", "0612345678");
await b.fill("input[name=address]", "Rue des tests");
await b.click("input[name=payment][value=transfer]");
await b.click(".checkout-sum .btn");
check(await b.wait("/^\\/fr\\/commande\\/INT-/.test(location.pathname)", 20000), `${tag} checkout: the order is placed`);
const ref = (await b.url()).split("?")[0].split("/").pop();
b.close();

const { data: so } = await db.from("shop_orders").select("lines, subtotal_c").eq("ref", ref).single();
check(so.lines.length === 2 && so.lines.every((l) => l.design?.v === 1 && l.design.items.length === 2), `${tag} order: each line keeps the whole wall`);
check(so.lines.every((l) => l.design.items[0].piece.kind === l.config.type), `${tag} order: its own piece comes first`);
check(so.subtotal_c === price * 100, `${tag} order: the price is the studio's (${so.subtotal_c / 100} = ${price})`);

// ---- the atelier opens it
const a = await open(w, h);
await a.go(`${base}/admin/login`);
check(await a.wait(`!!document.querySelector('input[name="email"]')`, 15000), `${tag} admin: the sign-in form shows`);
await a.fill('input[name="email"]', team.staff.email);
await a.fill('input[name="password"]', team.staff.password);
await a.click("[data-login]");
check(await a.wait("!location.pathname.startsWith('/admin/login')", 15000), `${tag} admin: staff signs in`);

async function opensTheWall(page, where) {
  await a.go(`${base}${page}`);
  check(await a.wait("document.querySelectorAll('[data-open-3d]').length === 2", 15000), `${tag} ${where}: "Ouvrir en 3D" on each piece`);
  check(await a.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} ${where}: no sideways scroll`);
  if (w < 768) check(await a.ev("[...document.querySelectorAll('[data-open-3d]')].every((e) => e.getBoundingClientRect().height >= 44)"), `${tag} ${where}: the links are 44 px or more`);
  const queries = await a.ev("[...document.querySelectorAll('[data-open-3d]')].map((e) => new URL(e.href).search)");
  const hands = [];
  for (const q of queries) {
    // the link names the public site; here the same address is opened on this build
    const v = await open(w, h);
    await v.go(`${base}/fr/configurateur${q}`);
    const s = await shown(v);
    hands.push(s.hand);
    check(same(s, made), `${tag} ${where}: the ${s.hand}'s link opens the wall the client made`);
    v.close();
  }
  check(hands.sort().join() === "mirror,neon", `${tag} ${where}: each link has its own piece in hand (${hands})`);
}
await opensTheWall(`/admin/commandes/${ref}`, "web order");

await a.go(`${base}/admin/commandes/${ref}`);
check(await a.wait("!!document.querySelector('[aria-labelledby=convert-title] button')", 15000), `${tag} convert: offered`);
await a.click("[aria-labelledby=convert-title] button");
check(await a.wait("location.pathname.startsWith('/admin/orders/C-')", 15000), `${tag} convert: opens the atelier order`);
const number = (await a.url()).split("?")[0].split("/").pop();
await opensTheWall(`/admin/orders/${number}?tab=documents`, "atelier order");

// ---- an order from before CON-20: no design, its piece still opens
const old = `INT-${Array.from({ length: 10 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
const { error } = await db.from("shop_orders").insert({
  ref: old, payment_method: "cod", customer_name: `Ancienne ${w}`, phone: "0612345678", city: "Oujda", zone: "oujda", lang: "fr",
  lines: [{ id: "l1", kind: "custom", title: "Néon sur mesure", detail: "« salam »", qty: 1, unit: 1800, estimate: true, madeToOrder: true, fragile: false, config: { type: "neon", query: "type=neon&text=salam&w=90" } }],
  subtotal_c: 180000, delivery_c: 0, total_c: 180000, deposit_c: 0,
});
check(!error, `${tag} old order: written`);
await a.go(`${base}/admin/commandes/${old}`);
check(await a.wait("document.querySelector('[data-open-3d]')?.href.endsWith('/fr/configurateur?type=neon&text=salam&w=90')", 15000), `${tag} old order: the link opens its piece, as before`);
a.close();
process.exit(done() ? 1 : 0);
