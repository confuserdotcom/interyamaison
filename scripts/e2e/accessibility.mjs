// Browser-only test. No axe code is imported into the storefront.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { open } from "./browser.mjs";

const [base = "http://localhost:3112"] = process.argv.slice(2);
const axe = readFileSync(fileURLToPath(import.meta.resolve("axe-core/axe.min.js")), "utf8");
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
for (const [width, height, lang] of [[390, 844, "fr"], [1440, 900, "en"]]) {
  const b = await open(width, height, { reduce: true });
  try {
    for (const path of ["", "/catalogue/bois", "/produit/miroir-rond-led", "/contact", "/panier"]) {
      const url = "/" + lang + path;
      await b.go(base + url, { wait: 1000 });
      assert.ok(await b.wait(`location.pathname === "${url}" && document.querySelector(".site-header .appearance")?.tapsLive && !!document.querySelector("main h1")`, 20000), url);
      await b.ev("document.fonts.ready.then(() => true)");
      await b.ev(axe);
      for (const theme of ["light", "dark"]) {
        const active = `(document.documentElement.dataset.appearance || "light") === "${theme}"`;
        if (!await b.ev(active)) await b.ev('document.querySelector(".site-header .appearance").click()');
        assert.ok(await b.wait(active), url + " " + theme);
        // A busy runner can still be painting the previous theme after a fixed delay.
        // Wait for the browser to paint and finish finite colour transitions.
        assert.ok(await b.wait(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
          resolve(!document.getAnimations().some(a => a instanceof CSSTransition &&
            a.transitionProperty.includes("color") && a.playState === "running"));
        })))`, 15000), url + " theme did not settle");
        const failures = await b.ev(`axe.run({ runOnly: { type: "tag", values: ${JSON.stringify(tags)} } })
          .then(r => r.violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))`);
        assert.deepEqual(failures, [], url + " " + theme + " " + JSON.stringify(failures));
        console.log("PASS", url, width, theme);
      }
    }
  } finally { b.close(); }
}
