// Read-only storefront checks. Run against a local build or the deployed domain.
import assert from "node:assert/strict";
import { open, sleep } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:3112";
// CSS viewport, language, expected content width, navigation size and studio panel.
for (const [w, h, lang, layout, nav, panel] of [
  [390, 844, "fr", 390, 16],
  [1440, 900, "en", 1440, 16],
  [1920, 1080, "fr", 1680, 18, 518],
  [2560, 1440, "en", 1920, 20, 575],
  [3440, 1440, "fr", 1920, 20],
  [3840, 2160, "en", 1920, 20],
]) {
  const b = await open(w, h, { reduce: true });
  try {
    const pages = [["", ".hero"], ["/catalogue/bois", ".cat-tabs"], ["/produit/miroir-rond-led", ".buybox"]];
    if (panel) pages.push(["/configurateur", ".studio-panel"]);
    for (const [path, selector] of pages) {
      const url = "/" + lang + path;
      await b.go(base + url, { wait: 1200 });
      assert.ok(await b.wait(`document.querySelector("${selector}") && document.querySelector(".site-header .appearance")?.tapsLive`, 20000), url);
      await b.ev("document.fonts.ready.then(() => true)");
      for (const mode of ["light", "dark"]) {
        const active = `(document.documentElement.dataset.appearance || "light") === "${mode}"`;
        if (!await b.ev(active)) await b.ev('document.querySelector(".site-header .appearance").click()');
        assert.ok(await b.wait(active), url + " " + mode);
        await sleep(550);
        const sizes = await b.ev(`(() => {
          const q = s => document.querySelector(s);
          const controls = document.querySelectorAll(".site-header-row, .cart-link, .hero-h, .cat-tabs a, .tab, .studio-tools, .studio-panel, .buybox, .cp-dock");
          return {
            nav: parseFloat(getComputedStyle(q(".site-nav a")).fontSize),
            layout: q(".site-header .wrap").offsetWidth,
            overflow: document.documentElement.scrollWidth - innerWidth,
            clipped: [...controls].filter(e => e.scrollWidth > e.clientWidth + 3).map(e => e.className),
            panel: q(".studio-panel")?.offsetWidth ?? null
          };
        })()`);
        assert.deepEqual(sizes, { nav, layout, overflow: 0, clipped: [], panel: path === "/configurateur" ? panel : null }, `${w} ${url} ${mode}: ${JSON.stringify(sizes)}`);
        console.log("PASS", w, url, mode);
      }
    }
  } finally { b.close(); }
}
