// Failure drills (CON-385, docs/runbooks/load.md "In a spike or an outage"): what a visitor on a
// phone sees when one provider fails. Each drill needs its own server:
//
//   db-down      the database does not answer. Build and start with
//                NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_ANON_KEY=x (rm -rf .next first)
//   photos-down  the photo optimizer refuses (402, as on Hobby past the monthly allowance): any
//                normal build; this script answers every /_next/image with 402 itself
//   ai-down      the AI provider fails: build and start with ANTHROPIC_API_KEY=sk-ant-drill-invalid
//
//   node scripts/e2e/drills.mjs http://localhost:3112 <drill> [screenshot dir]
// Checks run at 390×844 in French. Screenshots go to the folder given, one per page.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", drill = "photos-down", shots] = process.argv.slice(2);
const b = await open(390, 844);
const { check, done } = checker();
const shot = async (name) => { if (shots) await b.shot(join(shots, `${drill}-${name}.png`), { full: true }); };
const noSideways = () => b.ev("document.documentElement.scrollWidth <= innerWidth + 1");
const crashed = () => b.ev("!!document.querySelector('[data-error-page], .error-page') || /Application error|Internal Server Error/.test(document.body.innerText)");
const product = "/fr/produit/miroir-organique-laiton";

if (drill === "photos-down") {
  await b.send("Network.enable");
  b.on("Fetch.requestPaused", (p) => b.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 402, body: "" }).catch(() => {}));
  await b.send("Fetch.enable", { patterns: [{ urlPattern: "*/_next/image*", requestStage: "Request" }] });
}

for (const [name, path] of [["home", "/fr"], ["catalogue", "/fr/catalogue"], ["product", product]]) {
  await b.go(`${base}${path}`, { wait: 2500 });
  await b.ev(`(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); } scrollTo(0, 0); return true; })()`);
  await sleep(500);
  check(!(await crashed()), `${drill} ${name}: the page shows, no error page`);
  check(await noSideways(), `${drill} ${name}: no sideways scroll`);
  // a card further along a sideways row (the reviews) is lazy and not asked for until it scrolls in, healthy or not:
  // count the photos within the screen's width, as a visitor scrolling down sees them
  const pics = await b.ev(`[...document.querySelectorAll("main img")].filter((i) => { const r = i.getBoundingClientRect(); return i.checkVisibility() && r.right > 0 && r.left < innerWidth; }).map((i) => { const r = i.getBoundingClientRect(); return { w: r.width, h: r.height, ok: i.complete && i.naturalWidth > 0, orig: i.hasAttribute("data-orig") }; })`);
  check(pics.length > 0, `${drill} ${name}: photos are on the page (${pics.length})`);
  // a photo that cannot load still keeps its box, so nothing below it jumps
  check(pics.every((p) => p.w > 0 && p.h > 0), `${drill} ${name}: every photo keeps its size (${pics.filter((p) => !(p.w > 0 && p.h > 0)).length} collapsed)`);
  if (drill === "photos-down") {
    const shown = pics.filter((p) => p.ok).length;
    check(shown === pics.length, `${drill} ${name}: every photo still shows (${shown} of ${pics.length})`);
    // proof the photo is the original, not a size the optimizer kept: the fallback marks it (CON-395)
    check(pics.every((p) => !p.ok || p.orig), `${drill} ${name}: each shown photo came from the original file (${pics.filter((p) => p.ok && !p.orig).length} did not)`);
  }
  await shot(name);
}

if (drill === "db-down") {
  // the order cannot be checked against the catalogue: the checkout says so and offers WhatsApp (CON-279)
  const line = { id: "d1", kind: "product", slug: "miroir-organique-laiton", variant: "60x90", title: "Miroir", detail: "60 × 90 cm", qty: 1, unit: 1290, estimate: false, madeToOrder: false, fragile: false };
  await b.ev(`localStorage.setItem("interya-cart-v1", ${JSON.stringify(JSON.stringify([line]))}); true`);
  for (const path of ["panier", "commande"]) {
    await b.go(`${base}/fr/${path}`, { wait: 2500 });
    check(!(await crashed()), `${drill} /${path}: no error page`);
    check(!(await b.ev("!!document.querySelector('.checkout input[name=name]')")), `${drill} /${path}: no order form to fill in vain`);
    check(await b.ev("!!document.querySelector('a[href*=\"wa.me\"], a[href*=\"whatsapp\"]')"), `${drill} /${path}: WhatsApp is offered`);
    await shot(path);
  }
}

if (drill === "ai-down") {
  await b.go(`${base}${product}`, { wait: 2500 });
  const button = await b.ev("!!document.querySelector('.ai-open')");
  check(button, `${drill}: the advisor button shows (the site has a key)`);
  if (button) {
    await b.click(".ai-open");
    await b.wait("!!document.querySelector('.ai-panel textarea')", 5000);
    await b.fill(".ai-panel textarea", "Quel miroir pour une petite salle de bain ?");
    await b.ev("document.querySelector('.ai-form').requestSubmit(); true");
    const t0 = Date.now();
    await b.wait("document.querySelectorAll('.ai-msg.ai-a:not(.ai-typing)').length >= 2 || !document.querySelector('.ai-form')", 60000);
    console.log(`the advisor answered after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const said = await b.ev("[...document.querySelectorAll('.ai-msg.ai-a:not(.ai-typing)')].at(-1)?.textContent ?? ''");
    check(!!said && !(await crashed()), `${drill}: the advisor answers with a plain message (${said.slice(0, 80)})`);
    check(await b.ev("!!document.querySelector('.ai-human')"), `${drill}: and offers a person on WhatsApp`);
    await shot("advisor");
    // a second visitor, once the first answer failed: is the advisor still offered?
    await b.go(`${base}${product}`, { wait: 2500 });
    console.log(`after a failure the advisor button is ${(await b.ev("!!document.querySelector('.ai-open')")) ? "still shown" : "hidden"}`);
  }
}

check(b.errors.length === 0 || drill === "photos-down", `${drill}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
b.close();
process.exit(done() ? 1 : 0);
