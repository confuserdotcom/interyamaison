// ADR 0013 and 0015 in the browser: the product page shows the pictures of the chosen configuration.
// The test mirror "Lune" carries test pictures (lib/shop/testRenders.ts): studio shots per LED tone,
// room shots per size and tone (60 and 80 cm so far; 100 cm and the packshot are still to come). The gallery must show only pictures that
// match the choice, swap them when the client changes it, say "illustration", and the cart line must
// carry the matching picture. Lune's pictures are AI-made, so the caption (CON-405) and each alt text (CON-416) must say "AI-generated". Needs no database: the test data in the code is enough.
//   npm run e2e:pictures (against a build on :3112), or: node scripts/e2e/product-pictures.mjs http://localhost:3112 390 844 [shots-folder]
import "../catalogue/ts.mjs";
import { checker, open, sleep } from "./browser.mjs";

const { SEED_PRODUCTS } = await import("@/lib/shop/seed");
const { freshPictures } = await import("@/lib/shop/fresh");
const { galleryFor, keepView } = await import("@/lib/shop/images");

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const { check, done } = checker();
// as the shop shows it: the piece whole, from the side and close up first (CON-455, warm light), then the test pictures
const lune = freshPictures(SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led"));

// what the page should show for a configuration, computed by the same function, in order
const pictures = (size, finish, antifog = "no") => galleryFor(lune.images, { size, finish, choices: { antifog } }).images;
const expected = (size, finish) => pictures(size, finish).map((i) => i.src);
// what the page shows: the source behind each next/image URL of the main track
const shown = (b) => b.ev(`[...document.querySelectorAll(".gal-track img")].map((i) => {
  const u = new URL(i.currentSrc || i.src, location.href);
  return u.pathname === "/_next/image" ? u.searchParams.get("url") : u.pathname;
})`);
const pick = async (b, name, n) => {
  await b.ev(`document.querySelectorAll('input[name="${name}"]')[${n}].closest("label").click()`);
  await sleep(400);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const b = await open(w, h);
try {
  for (const lang of ["fr", "en"]) {
    await b.go(`${base}/${lang}/produit/miroir-rond-led`);
    await b.wait(`document.querySelectorAll(".gal-track img").length > 0 && document.querySelectorAll('input[name="finish"]').length === 2`, 30000);
    await b.ev(`localStorage.removeItem("interya-cart-v1")`);

    const open0 = await shown(b);
    check(same(open0, expected("60", "warm")), `${tag} ${lang}: opens on the warm 60 cm pictures (${open0.length})`);
    const own = ["", "-cote", "-detail"].map((v) => `/catalog/pieces/miroir-rond-led${v}.jpg`);
    check(same(open0.slice(0, 3), own) && open0.slice(3).every((s) => s.startsWith("/catalog/test-renders/miroir-rond-led/")), `${tag} ${lang}: the piece whole, from the side, close up, then only test renders, no stock picture`);
    check(await b.ev(`document.querySelector(".gal-caption[role=status]").hidden`), `${tag} ${lang}: no "no exact picture" line when one exists`);
    const alt = await b.ev(`document.querySelectorAll(".gal-track img")[3].alt`);
    check(lang === "fr" ? /illustration générée par IA, rendu de test/.test(alt) : /AI-generated illustration, test render/.test(alt), `${tag} ${lang}: a test render's alt text says AI-generated illustration and test render (CON-416)`);
    // Lune's test pictures are AI-made: the caption says so in so many words (FLUX licence, CON-405)
    const label = await b.ev(`document.querySelector(".gal-caption[data-label]")?.textContent ?? null`);
    check(lang === "fr" ? /^Images générées par IA/.test(label) : /^AI-generated images/.test(label), `${tag} ${lang}: the gallery caption says AI-generated (${label})`);
    check(await b.ev(`!!document.querySelector(".gal .pic")?.style.backgroundColor`), `${tag} ${lang}: the picture's colour shows while it loads`);

    // neutral LED: every picture swaps to the neutral ones
    await pick(b, "finish", 1);
    const neutral = await shown(b);
    check(same(neutral, expected("60", "neutral")), `${tag} ${lang}: neutral LED swaps the pictures`);
    check(!neutral.some((s) => open0.includes(s)), `${tag} ${lang}: no warm picture stays`);
    if (shots) await b.shot(`${shots}/product-pictures-${lang}-${w}-neutral.png`, { full: false });

    // 100 cm: the studio shots stay, the room shot follows the size
    await pick(b, "variant", 2);
    const big = await shown(b);
    check(same(big, expected("100", "neutral")), `${tag} ${lang}: 100 cm shows its own room picture`);
    // a size with no room picture of its own yet drops the room shot: the rest must not move
    const studio = (list) => list.filter((s) => !s.includes("/room-"));
    check(same(studio(big), studio(neutral)), `${tag} ${lang}: only the room picture changed with the size`);

    // anti-fog does not show in pictures: nothing changes
    await pick(b, "opt-antifog", 1);
    check(same(await shown(b), big), `${tag} ${lang}: anti-fog (invisible in pictures) keeps the pictures`);

    await b.ev(`document.querySelector(".buy-add").click()`);
    await sleep(500);
    const line = await b.ev(`JSON.parse(localStorage.getItem("interya-cart-v1") ?? "[]").at?.(-1) ?? JSON.parse(localStorage.getItem("interya-cart-v1") ?? "{}").lines?.at(-1)`);
    check(line?.image === big[0], `${tag} ${lang}: the cart line pictures the chosen look (${line?.image})`);

    // CON-230: on the second picture, a new LED tone keeps the client on the same kind of picture
    const before = pictures("100", "neutral", "yes");
    if (before.length > 1) {
      await b.ev(`(() => { const d = document.querySelectorAll(".gal-dots button")[1]; const r = document.querySelectorAll(".gal-rail button")[1]; (d && d.offsetParent ? d : r).click(); })()`);
      await sleep(1100);
      const after = pictures("100", "warm", "yes");
      const want = keepView(before, 1, after);
      // the picture on screen is changed in place, so the old one stays until the new one is ready
      // (it may move along the strip: the warm look opens on its 2026 picture, the neutral one has none)
      await b.ev(`document.querySelectorAll(".gal-track li")[1].dataset.was = "1"; true`);
      await pick(b, "finish", 0);
      await sleep(400);
      check(await b.ev(`document.querySelectorAll(".gal-track li")[${want}]?.dataset.was === "1"`), `${tag} ${lang}: the new tone swaps the picture in place (no empty frame)`);
      const at = await b.ev(`[...document.querySelectorAll(".gal-track li")].findIndex((li) => !li.hasAttribute("aria-hidden"))`);
      const left = await b.ev(`(() => { const t = document.querySelector(".gal-track"); return Math.round(t.scrollLeft / t.clientWidth); })()`);
      check(at === want && left === want, `${tag} ${lang}: a new tone keeps the ${before[1].shot ?? "second"} picture (on ${at}, strip at ${left}, want ${want})`);
    }

    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang}: no sideways scroll`);
    if (shots) await b.shot(`${shots}/product-pictures-${lang}-${w}.png`, { full: false });
  }

  // a product with no picture of the chosen finish: the closest pictures, a line, a 3D link
  await b.go(`${base}/fr/produit/miroir-ondule-sur-pied`);
  await b.wait(`document.querySelectorAll(".gal-track img").length > 0`, 30000);
  if (await b.ev(`document.querySelectorAll('input[name="finish"]').length > 1`)) {
    await pick(b, "finish", 1);
    const cap = await b.ev(`(() => { const c = document.querySelector(".gal-caption[role=status]"); return c.hidden ? null : c.textContent; })()`);
    const pics = await b.ev(`document.querySelectorAll(".gal-track img").length`);
    check(pics > 0 && (cap === null || /Pas encore de visuel de ce choix exact/.test(cap)), `${tag}: no exact picture never empties the gallery (${pics} pictures, line: ${cap})`);
  }
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
