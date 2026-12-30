// ADR 0013 in the browser: the product page shows the pictures of the chosen configuration. The round
// mirror "Lune" has its three views per light (lib/shop/fresh.ts). The gallery must show only pictures that match the choice, swap them when the client changes
// it, stay on the same view, and the cart line must carry the matching picture. Needs no database.
//   npm run e2e:pictures (against a build on :3112), or: node scripts/e2e/product-pictures.mjs http://localhost:3112 390 844 [shots-folder]
import "../catalogue/ts.mjs";
import { checker, open, sleep } from "./browser.mjs";

const { SEED_PRODUCTS } = await import("@/lib/shop/seed");
const { isShown } = await import("@/lib/shop/catalog");
const { galleryFor, keepView } = await import("@/lib/shop/images");

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const { check, done } = checker();
const lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led");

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
  // A decoded image can stay on screen while the selected file loads. Check the actual
  // picture after the swap, including on a cold image cache.
  await b.wait(`[...document.querySelectorAll(".gal-track img")].every(i => !i.currentSrc ||
    (new URL(i.currentSrc).searchParams.get("url") || new URL(i.currentSrc).pathname) ===
    (new URL(i.src).searchParams.get("url") || new URL(i.src).pathname))`, 8000);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const b = await open(w, h);
try {
  for (const lang of ["fr", "en"]) {
    await b.go(`${base}/${lang}/produit/miroir-rond-led`);
    await b.wait(`document.querySelectorAll(".gal-track img").length > 0 && document.querySelectorAll('input[name="finish"]').length >= 2`, 30000);
    await b.ev(`localStorage.removeItem("interya-cart-v1")`);

    const open0 = await shown(b);
    check(same(open0, expected("60", "warm")), `${tag} ${lang}: opens on the warm 60 cm pictures (${open0.length})`);
    const views = (light) => ["", "-cote", "-detail"].map((v) => `/catalog/pieces/miroir-rond-led-${light}${v}.jpg`);
    check(same(open0, views("warm")), `${tag} ${lang}: the piece whole, from the side, and close up only`);
    check(await b.ev(`document.querySelector(".gal-caption[role=status]").hidden`), `${tag} ${lang}: no "no exact picture" line when one exists`);
    const alt = await b.ev(`document.querySelectorAll(".gal-track img")[1].alt`);
    check(lang === "fr" ? /image d’ambiance/.test(alt) : /ambiance picture/.test(alt), `${tag} ${lang}: the alt text says it is an ambiance picture (${alt})`);
    const label = await b.ev(`document.querySelector(".gal-caption[data-label]")?.textContent ?? null`);
    check(/ambiance/i.test(label ?? ""), `${tag} ${lang}: the gallery caption says so too (${label})`);
    check(await b.ev(`!!document.querySelector(".gal .pic")?.style.backgroundColor`), `${tag} ${lang}: the picture's colour shows while it loads`);

    // neutral LED: every picture swaps to the neutral ones
    await pick(b, "finish", 1);
    const neutral = await shown(b);
    check(same(neutral, expected("60", "neutral")), `${tag} ${lang}: neutral LED swaps the pictures`);
    check(!neutral.some((s) => open0.includes(s)), `${tag} ${lang}: no warm picture stays`);
    if (shots) await b.shot(`${shots}/product-pictures-${lang}-${w}-neutral.png`, { full: false });

    check(same(neutral, views("neutral")), `${tag} ${lang}: the same three views in neutral light`);

    // the size does not show in these pictures: nothing changes
    await pick(b, "variant", 2);
    const big = await shown(b);
    check(same(big, neutral), `${tag} ${lang}: 100 cm keeps the pictures`);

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

  // every other colour of the catalogue opens on its own picture
  for (const p of SEED_PRODUCTS.filter((x) => isShown(x.category) && x.finishes?.length > 1)) {
    await b.go(`${base}/fr/produit/${p.slug}`);
    await b.wait(`document.querySelectorAll(".gal-track img").length > 0 && document.querySelectorAll('input[name="finish"]').length >= ${p.finishes.length}`, 30000);
    const wrong = [];
    for (const [n, f] of p.finishes.entries()) {
      await pick(b, "finish", n);
      const l = await shown(b);
      if (l[0] !== `/catalog/pieces/${p.slug}-${f.id}.jpg` || l.length < 3) wrong.push(`${f.id}: ${l.join(" ")}`);
    }
    check(!wrong.length, `${tag}: ${p.slug} shows each of its ${p.finishes.length} colours (${wrong.join("; ")})`);
  }
  // Count actual requests, including background downloads outside the visible gallery.
  const requested = new Set();
  await b.send("Network.enable");
  b.on("Network.requestWillBeSent", ({ request, type }) => {
    if (type !== "Image") return;
    const url = new URL(request.url);
    requested.add(url.searchParams.get("url") || url.pathname);
  });
  // Change options while looking at a detail in evening mode. The whole strip must change without losing the view.
  await b.ev('localStorage.setItem("interya.appearance", "dark")');
  for (const [slug, picks] of [
    ...["hollywood", "rectangle-led", "goutte-led", "salon-logo", "nuage-led"].map(id => ["miroir-" + id, [["light", 1, "neutral"]]]),
    ["entree-lune", [["wood", 2, "black-warm"], ["light", 1, "black-neutral"]]],
    ["mur-tv-niche", [["wood", 1, "oak-white"], ["panel", 1, "oak-dark"], ["panel", 2, "oak-plain"]]],
  ]) {
    requested.clear();
    await b.go(`${base}/fr/produit/${slug}`);
    await b.wait('document.querySelectorAll(".gal-track img").length === 4', 30000);
    await b.ev(`[...document.querySelectorAll(".gal-dots button, .gal-rail button")].filter(el => el.offsetParent)[3].click()`);
    await b.wait('document.querySelectorAll(".gal-track li")[3]?.getAttribute("aria-hidden") !== "true"');
    if (w <= 900 && slug === "mur-tv-niche") {
      await sleep(1500);
      const selected = await shown(b);
      const photos = [...requested].filter((path) => path.startsWith("/catalog/pieces/" + slug));
      check(photos.length > 0 && photos.length <= 4 && photos.every((path) => selected.includes(path)),
        `${tag}: browsing a TV wall fetches only the selected finish (${photos.length} photos)`);
    }
    for (const [group, index, file] of picks) {
      await pick(b, "opt-" + group, index);
      const views = ["", "-cote", "-detail", "-detail2"].map((suffix) => `/catalog/pieces/${slug}-${file}${suffix}.jpg`);
      check(await b.ev(`(() => {
        const shade = document.querySelector(".gal-track [data-evening] .evening-shade");
        return shade && getComputedStyle(shade).opacity === "1" && shade.parentElement.hasAttribute("data-neutral") === ${file.endsWith("neutral")} &&
          getComputedStyle(shade).maskImage.includes("/lighting/${slug.replace(/^miroir-/, "")}.svg");
      })()`), `${tag}: ${slug} keeps its frontal photo under the ${file} evening light`);
      const loaded = await b.wait(`(() => {
        const img = document.querySelectorAll(".gal-track img")[3];
        if (!img?.complete || !img.naturalWidth || !img.currentSrc || img.closest("li").getAttribute("aria-hidden") === "true") return false;
        const url = new URL(img.currentSrc);
        return (url.searchParams.get("url") || url.pathname) === ${JSON.stringify(views[3])};
      })()`);
      check(loaded && same(await shown(b), views), `${tag}: ${slug} shows all four ${file} views and stays on the detail`);
    }
  }
  // any neon tube can be picked: one without pictures keeps the sign on screen, and a line says so
  await b.go(`${base}/fr/produit/neon-salam`);
  await b.wait(`document.querySelectorAll(".gal-track img").length > 0`, 30000);
  await sleep(500);
  await b.ev(`window.dispatchEvent(new CustomEvent("product:config", { detail: { configuration: { size: "60", finish: "green", choices: {} }, studio: "type=neon" } })); true`);
  await sleep(400);
  const other = await shown(b);
  const line = await b.ev(`(() => { const c = document.querySelector(".gal-caption[role=status]"); return c.hidden ? null : c.textContent; })()`);
  check(other[0] === "/catalog/pieces/neon-salam-warm.jpg" && /Pas encore de visuel de ce choix exact/.test(line ?? ""), `${tag}: a tube with no picture keeps the sign on screen and says so (${other[0]}, ${line})`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
