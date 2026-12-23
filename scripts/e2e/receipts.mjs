// After ordering (CON-297, CON-298, CON-299): the order's link, the steps to pay, a receipt sent from
// the order page, refused then confirmed in the admin, finding the order again, and large pieces'
// delivery. Local build, local database:
//   npm run db:seed-users && node scripts/e2e/receipts.mjs http://localhost:3112 390 844
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep, underIcons } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = ({ data, error }) => { if (error) throw error; return data; };
// A run that stopped half-way leaves receipts waiting, and Today lists only the oldest few: close
// this test's earlier orders so the new receipt is among them.
ok(await svc.from("shop_orders").update({ status: "cancelled" }).eq("customer_name", "Salma Reçu").neq("status", "cancelled"));

// a real JPEG, small: the one the site shows in its reviews
const dir = mkdtempSync(join(tmpdir(), "interya-recu-"));
const jpg = join(dir, "recu.jpg"), fake = join(dir, "faux.jpg");
writeFileSync(jpg, readFileSync(new URL("../../public/photos/client-miroir-ondule.jpg", import.meta.url)));
writeFileSync(fake, "not a picture");

const shot = async (b, name) => { if (shots) await b.shot(`${shots}/${name}-${w}.png`); };
const screen = async (b, name, scope = "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  if (w >= 600) return;
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(`${scope} :is(button, .btn, summary, input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([tabindex="-1"]))`)})]
    .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};
const login = async (who) => {
  const s = await open(w, h);
  await s.go(`${base}/admin/login`);
  await s.fill('input[name="email"]', who.email);
  await s.fill('input[name="password"]', who.password);
  await s.click("[data-login]");
  await s.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await s.fill('input[name="code"]', await freshCode(who.totpSecret));
    await s.click("[data-verify]");
    await s.wait("location.pathname === '/admin'");
  }
  return s;
};
const order = async (over = {}) => {
  const ref = `INT-${Array.from({ length: 10 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 32)]).join("")}`;
  return ok(await svc.from("shop_orders").insert({
    ref, payment_method: "cashplus", customer_name: "Salma Reçu", phone: "0612345678", email: null, city: "Oujda", zone: "oujda", lang: "fr",
    lines: [{ id: "l1", kind: "custom", config: { type: "mirror", query: "s=rect&w=80&h=160&f=none" }, title: "Miroir rectangle", detail: "80 × 160 cm", qty: 1, unit: 3000, estimate: false, madeToOrder: true, fragile: true, side: 160 }],
    subtotal_c: 300000, delivery_c: 30000, total_c: 330000, deposit_c: 100000, ...over,
  }).select("id, ref").single());
};
const pickFile = async (b, path) => {
  const { root } = await b.send("DOM.getDocument", { depth: 1 });
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: ".receipt input[type=file]" });
  await b.send("DOM.setFileInputFiles", { nodeId, files: [path] });
};
const saveDetails = async (m, v) => {
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('input[name=tname]')");
  for (const [k, x] of Object.entries(v)) await m.fill(`input[name="${k}"]`, x);
  await m.click("[data-shop-save]");
  return m.wait("/Enregistré/.test(document.body.innerText)", 10000);
};
const before = ok(await svc.from("shop_settings").select("data").eq("id", 1).single()).data;

const m = await login(team.manager);
const b = await open(w, h);
try {
  // ---- the settings' stand-in details are never shown to a client
  await saveDetails(m, { tname: "Nom du gérant (à renseigner)" });
  const o = await order();
  await b.go(`${base}/fr/commande/${o.ref}`);
  check(await b.wait("!!document.querySelector('[data-details-soon]')", 10000), `${tag} order: stand-in payment details are not shown, the client is told to wait`);
  check(!(await b.ev("/renseigner/.test(document.body.innerText) || !!document.querySelector('.receipt')")), `${tag} order: and no receipt is asked for`);

  check(await saveDetails(m, { tname: "Salma Benali", largeOver: "100", largePct: "5", largeOverMore: "150", largePctMore: "10" }), `${tag} admin: payment details and large pieces saved`);
  await screen(m, "shop settings", "[data-large-rule]");

  // ---- the link and the steps
  await b.go(`${base}/fr/commande/${o.ref}`);
  await b.wait("!!document.querySelector('[data-keep-link]')", 10000);
  check((await b.ev("document.querySelector('.keep-link-url').value")).endsWith(`/fr/commande/${o.ref}`), `${tag} order: its link is there to keep`);
  check((await b.ev("document.querySelector('[data-keep-link] a').href")).startsWith("https://wa.me/?text="), `${tag} order: and can be sent on WhatsApp`);
  const guide = await b.ev("document.querySelector('[data-pay-guide=cashplus]')?.innerText ?? ''");
  check(guide.includes("Salma Benali") && /1\s000\sDH/.test(guide), `${tag} order: CashPlus step by step, with the amount and the name (${guide.slice(0, 60)})`);
  check(!!(await b.ev("document.querySelector('[data-open-3d]')?.href.includes('/fr/configurateur?')")), `${tag} order: the piece opens in 3D`);
  check((await b.ev("document.querySelector('[data-delivery]').innerText")).match(/300\sDH/), `${tag} order: the delivery is written`);
  await screen(b, "order page");
  await shot(b, "order");

  // ---- the receipt: a wrong file, then a real one
  await pickFile(b, fake);
  check(await b.wait("!!document.querySelector('.receipt [role=alert]')", 15000), `${tag} receipt: a file that is not a picture is refused`);
  await pickFile(b, jpg);
  check(await b.wait("document.querySelector('[data-receipt]')?.dataset.receipt === 'waiting'", 15000), `${tag} receipt: sent, and being checked`);
  const paid = async () => ok(await svc.from("shop_orders").select("paid_c").eq("id", o.id).single()).paid_c;
  check((await paid()) === 0, `${tag} receipt: sending it moves no money`);

  // ---- the team: on Today, refuse with a reason
  await m.go(`${base}/admin/commandes/${o.ref}`);
  check(await m.wait("document.querySelector('#recus img')?.complete && document.querySelector('#recus img').naturalWidth > 0", 15000), `${tag} admin: the receipt shows`);
  await screen(m, "receipt", "#recus");
  await m.ev("document.querySelector('#recus').scrollIntoView()");
  await shot(m, "admin-receipt");
  await m.click("[data-decide-receipt] .btn-quiet");
  await m.fill('[data-decide-receipt] input[name="reason"]', "Le code du reçu est illisible");
  await m.click("[data-decide-receipt] .btn:not(.btn-quiet)");
  check(await m.wait("!!document.querySelector('[data-receipt=refused]')", 10000), `${tag} admin: refused`);
  await b.go(`${base}/fr/commande/${o.ref}`);
  check(await b.wait("document.querySelector('.receipt')?.innerText.includes('Le code du reçu est illisible')", 10000), `${tag} order: the client reads why`);

  // ---- a second one, confirmed
  await pickFile(b, jpg);
  await b.wait("document.querySelector('[data-receipt]')?.dataset.receipt === 'waiting'", 15000);
  await m.go(`${base}/admin`);
  check(await m.wait(`!!document.querySelector('[data-today-receipt="${o.ref}"]')`, 10000), `${tag} admin: it waits on Today`);
  await m.go(`${base}/admin/commandes/${o.ref}`);
  await m.wait("!!document.querySelector('[data-decide-receipt]')", 10000);
  await m.click("[data-decide-receipt] .btn:not(.btn-quiet)");
  check(await m.wait("!!document.querySelector('[data-receipt=confirmed]')", 10000), `${tag} admin: confirmed`);
  check((await paid()) === 100000, `${tag} admin: the deposit is in the ledger once (${await paid()})`);
  await b.go(`${base}/fr/commande/${o.ref}`);
  check(await b.wait("document.querySelector('[data-receipt]')?.dataset.receipt === 'confirmed' && document.querySelector('.pay-box').dataset.due === '2300'", 10000), `${tag} order: confirmed, and what is left is asked for`);

  // ---- a lost link
  const find = async (ref, phone) => {
    await b.go(`${base}/fr/commande/retrouver`);
    await b.fill('input[name="ref"]', ref);
    await b.fill('input[name="phone"]', phone);
    await b.click("[data-find-order] button");
  };
  await find(o.ref, "0699999999");
  check(await b.wait("!!document.querySelector('#find-error')", 10000), `${tag} find: the wrong phone opens nothing`);
  await screen(b, "find");
  const hidden = await underIcons(b, "[data-find-order]");
  check(hidden.length === 0, `${tag} find: what is typed stays clear of the icons (${hidden.join(", ")})`);
  await shot(b, "find");
  await find(o.ref.toLowerCase().replace("-", " "), "+212 6 12 34 56 78");
  check(await b.wait(`location.pathname === '/fr/commande/${o.ref}'`, 10000), `${tag} find: number and phone, typed their own way, open the order`);

  // ---- large pieces: the same delivery on the product page, in the cart and at the checkout
  await b.go(`${base}/fr/produit/miroir-ondule-sur-pied`);
  const large = await b.ev(`(async () => {
    const wait = (f) => new Promise((ok) => { let n = 0; const t = setInterval(() => { const v = f(); if (v || n++ > 40) { clearInterval(t); ok(v); } }, 100); });
    for (const r of document.querySelectorAll('input[name=variant]')) { r.click(); await new Promise((x) => setTimeout(x, 150)); const e = document.querySelector('.buybox [data-large]'); if (e) return Number(e.dataset.large); }
    const e = await wait(() => document.querySelector('.buybox [data-large]')); return e ? Number(e.dataset.large) : 0; })()`);
  check(large > 0, `${tag} large: the product page says what the size adds (${large} DH)`);
  await b.click(".buy-add");
  await sleep(600);
  await b.go(`${base}/fr/panier`);
  check(await b.wait(`Number(document.querySelector('.cart-sum [data-large]')?.dataset.large) === ${large}`, 10000), `${tag} large: the cart says the same`);
  await screen(b, "cart");
  await shot(b, "cart");
  await b.go(`${base}/fr/commande`);
  check(await b.wait(`Number(document.querySelector('.checkout-sum [data-large], .checkout [data-large], main [data-large]')?.dataset.large) === ${large}`, 10000), `${tag} large: and the checkout`);
  check(await b.ev("document.querySelectorAll('[data-pay-guide] li').length") >= 3, `${tag} checkout: the way to pay is explained`);
  await screen(b, "checkout");
  await shot(b, "checkout");
} finally {
  await svc.from("shop_settings").update({ data: before }).eq("id", 1);
  // saving from the admin refreshes the site's cached settings
  await m.go(`${base}/admin/boutique`);
  await m.wait("!!document.querySelector('[data-shop-save]')");
  await m.click("[data-shop-save]");
  await m.wait("/Enregistré/.test(document.body.innerText)", 10000);
  m.close();
  b.close();
}
process.exit(done() ? 1 : 0);
