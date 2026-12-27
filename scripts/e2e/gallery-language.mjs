// node scripts/e2e/gallery-language.mjs http://localhost:3137
import { open, checker, sleep } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3112";
const { check, done } = checker();
for (const width of [390, 1440]) {
  const b = await open(width, 844, { reduce: width === 390 });
  try {
    await b.go(base + "/en");
    await b.wait('!!document.querySelector(".home-more")');
    check(await b.ev('[...document.querySelectorAll(".home-more b")].map(el => el.textContent).join() === "Woodwork,Art,Wallpaper"'), width + " category order");
    check(await b.ev('!!document.querySelector(".home-atelier [data-promise]") && !document.querySelector(".home-atelier img")'), width + " workshop story without photos");
    await b.ev('document.querySelector(".site-header .appearance").click()');
    await b.ev("window.scrollTo(0, 2345)");
    await sleep(400);
    for (const [lang, dark] of [["fr", true], ["en", true], ["fr", false], ["en", false]]) {
      if (lang === "fr" && !dark) await b.ev('document.querySelector(".site-header .appearance").click()');
      await b.ev(`document.querySelector('.lang a[lang="${lang}"]').click()`);
      check(await b.wait(`document.documentElement.lang === "${lang}"`, 15000), width + " changed to " + lang);
      await sleep(550);
      check(await b.ev(`(document.documentElement.dataset.appearance === "dark") === ${dark}`), width + " keeps " + (dark ? "dark" : "light") + " in " + lang);
      check(await b.ev("scrollY === 2345"), width + " keeps position in " + lang);
    }
    await b.go(base + "/en/produit/miroir-hollywood");
    await b.wait('!!document.querySelector(".gal-track img")');
    const lit = (selector, opacity) => b.wait(`[...document.querySelectorAll("${selector} .pic")].filter(p =>
      p.querySelector(".evening-shade") && getComputedStyle(p.querySelector(".evening-shade")).opacity === "${opacity}").length === 4`);
    check(await lit(".gal-track", 0), width + " four distinct day views");
    await b.ev('document.querySelector(".site-header .appearance").click()');
    for (const selector of [".gal-track", ".gal-rail"]) {
      check(await lit(selector, 1), width + " evening in " + selector);
    }
    await b.ev('document.querySelector(".gal-zoom").click()');
    check(await lit(".lightbox-track", 1), width + " evening in full screen");
  } finally { b.close(); }
}
process.exit(done() ? 1 : 0);
