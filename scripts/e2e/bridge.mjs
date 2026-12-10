// A web order becomes an atelier order (CON-24, CON-25, ADR 0002), with real clicks, against a
// local build and the local database:
//   npm run db:seed-users && node scripts/e2e/bridge.mjs http://localhost:3112 1440 900
// The web order is written straight into the local database, as checkout writes it; the shop
// e2e (scripts/e2e/shop.mjs) already proves checkout. This one proves what happens next.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;

// the local database only: this script writes rows
const st = (() => {
  const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  return JSON.parse(out.slice(out.indexOf("{")));
})();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("bridge e2e runs against the local database only");
const db = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const ref = `INT-${Array.from({ length: 6 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
const local = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const { error: insErr } = await db.from("shop_orders").insert({
  ref, payment_method: "cod", customer_name: `Bridge ${w}`, phone: `06 ${local.replace(/(\d{2})(?=\d)/g, "$1 ")}`.trim(), email: null,
  city: "Oujda", address: "12 rue de l'atelier", zone: "oujda", lang: "fr",
  lines: [
    { id: "l1", kind: "custom", title: "Néon sur mesure", detail: "« salam », 90 cm", qty: 1, unit: 1800, estimate: true, madeToOrder: true, fragile: false, config: { type: "neon", query: "type=neon&t=salam&w=90" } },
    { id: "l2", kind: "product", slug: "miroir-arche", variant: "60x90", title: "Miroir Arche", detail: "60 × 90 cm", qty: 2, unit: 1200, estimate: false, madeToOrder: false, fragile: true },
  ],
  subtotal: 4200, delivery: 50, total: 4250, deposit: 900, paid: 900,
});
if (insErr) throw new Error(`web order: ${insErr.message}`);

const screenRules = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await b.ev(`[...document.querySelectorAll(":is(main, [role=main]) button, :is(main, [role=main]) a.btn")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

const signIn = async (x) => {
  await x.go(`${base}/admin/login`);
  // a second browser on a busy CI runner can take longer than fill's 5 s to show the form
  check(await x.wait(`!!document.querySelector('input[name="email"]')`, 15000), `${tag}: the sign-in form shows`);
  await x.fill('input[name="email"]', team.staff.email);
  await x.fill('input[name="password"]', team.staff.password);
  await x.click("[data-login]");
  check(await x.wait("!location.pathname.startsWith('/admin/login')", 15000), `${tag}: staff signs in`);
};

const b = await open(w, h);
await signIn(b);
// a second person has the same web order open, from before the conversion
const late = await open(w, h);
await signIn(late);
await late.go(`${base}/admin/commandes/${ref}`);

// one Orders list (CON-42): the new web order is in "À confirmer", next to atelier orders, and opens from there
const row = (r) => `[data-order-row="${r}"], [data-order="${r}"]`;
const shown = (r) => `[...document.querySelectorAll('${row(r)}')].some((e) => e.offsetParent)`;
await b.go(`${base}/admin/orders?stage=confirm`);
check(await b.wait(shown(ref)), `${tag} list: the web order is in "À confirmer"`);
check(await b.ev(`document.querySelector('[data-stage="confirm"]')?.getAttribute('aria-current') === "page"`), `${tag} list: "À confirmer" is the current stage`);
check(await b.ev(`[...document.querySelectorAll('${row(ref)}')].every((e) => e.dataset.source === "web")`), `${tag} list: the row says it came from the site`);
await screenRules(b, "orders list");
await b.go(`${base}/admin/orders`);
check(await b.wait(shown(ref)), `${tag} list: a new web order is also "En cours"`);
check(await b.ev(`!!document.querySelector('[data-source="atelier"]')`), `${tag} list: atelier orders are in the same list`);
// the "Site" filter replaces the old shop list (CON-82): web orders only, with how they pay and the city
await b.go(`${base}/admin/commandes?statut=new`);
check(await b.wait(`location.pathname === "/admin/orders" && location.search.includes("source=site") && location.search.includes("stage=confirm")`, 15000), `${tag} site: the old shop list opens the Orders list on the site`);
check(await b.wait(shown(ref)), `${tag} site: the web order is there`);
check(await b.ev(`document.querySelector('[data-source-chip="site"]')?.getAttribute('aria-current') === "page"`), `${tag} site: "Site" is the current filter`);
check(await b.ev(`!document.querySelector('[data-source="atelier"]')`), `${tag} site: no atelier order`);
check(await b.ev(`[...document.querySelectorAll('${row(ref)} [data-site]')].some((e) => e.offsetParent && e.textContent.includes("À la livraison"))`), `${tag} site: the row names how it is paid (cash on delivery)`);
check(await b.ev(`[...document.querySelectorAll('${row(ref)}')].some((e) => e.offsetParent && e.textContent.includes("Oujda"))`), `${tag} site: the row names the city`);
await screenRules(b, "orders list, site");
await b.go(`${base}/admin/orders?source=atelier`);
check(await b.wait(`!!document.querySelector('[data-source="atelier"]')`) && await b.ev(`!document.querySelector('[data-source="web"]')`), `${tag} atelier: atelier orders only`);
await b.go(`${base}/admin/orders?q=${ref}`);
check(await b.wait(shown(ref)), `${tag} list: the search finds the web reference`);
// the table on a wide screen, the cards on a phone: click whichever is shown
await b.click(await b.ev(`document.querySelector('[data-order-row="${ref}"] a')?.offsetParent ? '[data-order-row="${ref}"] a' : '[data-order="${ref}"] a'`));
check(await b.wait(`location.pathname === "/admin/commandes/${ref}"`, 15000), `${tag} list: the row opens the web order`);

await b.go(`${base}/admin/commandes/${ref}`);
check(await b.wait("!!document.querySelector('#convert-title')"), `${tag}: the web order offers the atelier order`);
check(await b.ev(`document.querySelector('[aria-labelledby=convert-title]').textContent.replace(/\\s/g, '').includes('4250')`), `${tag}: the offer states the total`);
check(await b.ev(`/estimé/i.test(document.querySelector('[aria-labelledby=convert-title]').textContent)`), `${tag}: the offer warns about the estimated price`);
check(await b.ev(`/déjà encaissés/.test(document.querySelector('[aria-labelledby=convert-title]').textContent)`), `${tag}: the offer flags the money taken online`);
await screenRules(b, "web order");
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/bridge-before-${w}.png`, { full: true });

await b.click("[aria-labelledby=convert-title] button");
check(await b.wait("location.pathname.startsWith('/admin/orders/C-')", 15000), `${tag}: converting opens the atelier order`);
const number = (await b.url()).split("?")[0].split("/").pop();

const { data: o } = await db.from("orders").select("id, agreed_c, deposit_c, note, client_id, shop_order_id").eq("number", number).single();
const { data: items } = await db.from("order_items").select("kind, qty, unit_c").eq("order_id", o.id).order("position");
const { data: c } = await db.from("clients").select("name, phone").eq("id", o.client_id).single();
check(o.agreed_c === 425000 && o.deposit_c === 90000, `${tag}: total and deposit as charged online`);
check(items.reduce((s, i) => s + i.qty * i.unit_c, 0) === o.agreed_c && items.length === 3, `${tag}: the lines add up to the total`);
check(c.name === `Bridge ${w}` && c.phone === `+2126${local}`, `${tag}: the client is the web buyer, phone in E.164`);
check(o.note.includes(ref), `${tag}: the atelier order names the web order`);
const { data: ev } = await db.from("order_events").select("meta").eq("order_id", o.id).eq("kind", "created").single();
check(ev.meta.shop_order === ref && ev.meta.web_paid_c === 90000, `${tag}: the money taken online is kept on the event`);

// the second person, on the old page, converts too: same atelier order, nothing new
await late.click("[aria-labelledby=convert-title] button");
check(await late.wait(`location.pathname === "/admin/orders/${number}"`, 15000), `${tag}: converting again opens the same atelier order`);
late.close();

// back on the web order: a link, no second button, and the money taken online is flagged
await b.go(`${base}/admin/commandes/${ref}`);
check(await b.wait(`!!document.querySelector('a[href="/admin/orders/${number}"]')`), `${tag}: the web order links to ${number}`);
check(!(await b.ev("!!document.querySelector('#convert-title')")), `${tag}: no second conversion is offered`);
check(await b.ev(`/déjà encaissés/.test(document.querySelector('[aria-labelledby=atelier-title]').textContent)`), `${tag}: the money taken online is flagged`);
await screenRules(b, "converted");

// in the list, the converted order shows once: as the atelier order, not as the web one
await b.go(`${base}/admin/orders`);
check(await b.wait(shown(number)), `${tag} list: the atelier order ${number} is listed`);
check(!(await b.ev(`!!document.querySelector('${row(ref)}')`)), `${tag} list: the web order is not listed a second time`);
await b.shot(`${process.env.TMPDIR ?? "/tmp"}/bridge-after-${w}.png`, { full: true });
b.close();

const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("shop_order_id", o.shop_order_id);
check(count === 1, `${tag}: exactly one atelier order`);
process.exit(done() ? 1 : 0);
