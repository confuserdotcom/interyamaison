// One piece, one price (eng D3, journey 6A): a size, finish and quantity picked on a
// product page cost the same on that page, in the 3D studio its link opens, and in
// the order once the studio adds it.
// usage: node scripts/e2e/price-parity.mjs http://localhost:3112 [width] [height]
import { open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const b = await open(+w, +h);
let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error(`✗ ${msg}`); } else console.log(`✓ ${msg}`); };
const norm = (s) => (s ?? "").replace(/\s+/g, " ").replace(/^≈ /, "").trim();

// size: which size button (1-based, 0 = keep the first); finish: which finish (CSS selector
// inside the buy box, or null); qty: how many
const CASES = [
  { slug: "miroir-organique-laiton", size: 3, finish: ".opt-row .swatch:nth-child(2) input", qty: 2 },
  { slug: "miroir-rond-led", size: 0, finish: ".opt-row .swatch:nth-child(2) input", qty: 1 },
  { slug: "neon-salam", size: 2, finish: ".np-presets .np-swatch:last-child input", qty: 1 },
  { slug: "tasseaux-chene", size: 1, finish: ".opt-row .swatch:nth-child(2) input", qty: 1 },
  { slug: "tableau-pivoine", size: 2, finish: ".opt-row .swatch:nth-child(2) input", qty: 1 },
];

for (const c of CASES) {
  await b.go(`${base}/fr/produit/${c.slug}`);
  await b.ev("document.documentElement.style.scrollBehavior='auto'; localStorage.removeItem('interya-cart-v1')");
  await b.go(`${base}/fr/produit/${c.slug}`);
  await b.ev("document.documentElement.style.scrollBehavior='auto'");
  const has = (s) => b.ev(`!!document.querySelector(${JSON.stringify(`.buybox ${s}`)})`);
  if (c.finish && await has(c.finish)) { await b.click(`.buybox ${c.finish}`); await sleep(300); }
  const sizeSel = `.buybox fieldset:last-of-type .opt-btn:nth-child(${c.size}) input`;
  if (c.size && await b.ev(`!!document.querySelector(${JSON.stringify(sizeSel)})`)) { await b.click(sizeSel); await sleep(300); }
  for (let i = 1; i < c.qty; i++) { await b.click(".buybox .qty button:last-child"); await sleep(150); }
  await sleep(500);
  const pdp = norm(await b.ev("document.querySelector('.buy-price-wrap .sr-only').textContent"));
  const link = await b.ev("[...document.querySelectorAll('.buybox a')].find((a) => /configurateur\\?/.test(a.href))?.getAttribute('href') ?? ''");
  ok(/from=/.test(link), `${c.slug}: the 3D link names the product (${link})`);
  if (!link) continue;

  await b.go(base + link);
  await sleep(2500);
  const studio = norm(await b.ev("document.querySelector('.studio-amount-wrap .sr-only')?.textContent"));
  const estimate = await b.ev("/≈/.test(document.querySelector('.studio-amount-wrap .sr-only')?.textContent ?? '')");
  ok(!estimate, `${c.slug}: the studio shows the catalogue price, not an estimate`);
  ok(studio === pdp, `${c.slug}: studio price = product page (${studio} / ${pdp})`);
  ok(await b.ev(`!!document.querySelector('.studio-price a[href$="/produit/${c.slug}"]')`), `${c.slug}: the studio links back to the product`);

  await b.ev("document.querySelector('.studio-actions .btn').click()");
  await sleep(400);
  await b.go(`${base}/fr/panier`);
  await sleep(800);
  const lines = await b.ev("[...document.querySelectorAll('.line-price .sr-only')].map((p) => p.textContent)");
  ok(lines.length === 1, `${c.slug}: one line in the order (${lines.length})`);
  ok(norm(lines[0]) === pdp && !/≈/.test(lines[0] ?? ""), `${c.slug}: order price = product page (${norm(lines[0])} / ${pdp})`);
}

// an option chosen in the studio (anti-fog on Lune, CON-160) is priced there and goes with the piece into the cart
{
  const want = "1 100 DH"; // Ø 80 cm counts as 1 m², 650 with its LED (the owner's list, CON-167) + anti-fog 450
  await b.go(`${base}/fr/panier`);
  await b.ev("localStorage.removeItem('interya-cart-v1')");
  await b.go(`${base}/fr/configurateur?r=bath&s=round&w=80&h=80&f=none&l=back&k=warm&fog=1&from=miroir-rond-led`);
  await sleep(2500);
  const studio = norm(await b.ev("document.querySelector('.studio-amount-wrap .sr-only')?.textContent"));
  ok(studio.replace(/\s/g, "") === want.replace(/\s/g, ""), `anti-fog: studio price counts the option (${studio})`);
  await b.ev("document.querySelector('.studio-actions .btn').click()");
  await sleep(400);
  await b.go(`${base}/fr/panier`);
  await sleep(800);
  const line = norm(await b.ev("document.querySelector('.line-price .sr-only')?.textContent"));
  ok(line === studio, `anti-fog: order price = studio (${line} / ${studio})`);
  ok(await b.ev("/anti-buée/i.test(document.querySelector('main')?.textContent ?? '')"), "anti-fog: the cart line names the option");
}

// a size the catalogue does not sell is made to measure: the studio says it is an estimate
await b.go(`${base}/fr/configurateur?r=hall&s=organic&w=95&h=135&f=brass&from=miroir-organique-laiton`);
await sleep(2500);
ok(await b.ev("/≈/.test(document.querySelector('.studio-amount-wrap .sr-only')?.textContent ?? '')"), "an unsold size in the studio is shown as an estimate");

const errs = b.errors.filter((e) => !/WebGL|THREE\.|GPU|favicon|404 \(Not Found\)|Failed to load resource/.test(e));
ok(errs.length === 0, `no script errors${errs.length ? `: ${errs.slice(0, 3).join(" | ")}` : ""}`);
console.log(failed ? `${failed} failed` : "all good");
process.exit(failed ? 1 : 0);
