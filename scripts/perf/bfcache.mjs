// Back and Forward from the browser's memory (bfcache, CON-380): opens each page, follows a link to
// another page, goes Back, and says whether the page came back from memory (instant) or was loaded
// again, with Chrome's reasons when it was not kept. A page Chrome dropped for its own reasons
// ("Circumstantial", e.g. CacheFlushed) is tried once more; only reasons the page causes
// ("PageSupportNeeded", e.g. an unload handler or Cache-Control: no-store) fail it.
//   node scripts/perf/bfcache.mjs https://interyamaison.vercel.app [w=390] [h=844]
// npm run e2e:bfcache runs it on the local build at 390 and 1440.
import { open, sleep } from "../e2e/browser.mjs";

const [site = "https://interyamaison.vercel.app", w = "390", h = "844"] = process.argv.slice(2);
const pages = ["/fr", "/fr/catalogue", "/fr/catalogue/miroirs", "/fr/produit/miroir-organique-laiton", "/fr/atelier", "/fr/panier"];
const b = await open(+w, +h);
await b.send("Page.enable");
let reasons = null;
b.on("Page.backForwardCacheNotUsed", (p) => { reasons = p.notRestoredExplanations.map((r) => `${r.reason} (${r.type})`); });
const tryPage = async (p) => {
  reasons = null;
  await b.go(`${site}${p}`, { wait: 2500 });
  await b.ev("window.__kept = 'yes'; true");
  // a plain navigation away (a full page load, as a link from search or a shared link would be)
  await b.send("Page.navigate", { url: `${site}/fr/legal/mentions-legales` });
  await sleep(2500);
  await b.send("Runtime.evaluate", { expression: "history.back()" });
  await sleep(2000);
  return { kept: await b.ev("window.__kept === 'yes'"), reasons };
};
const rows = [];
for (const p of pages) {
  let r = await tryPage(p);
  if (!r.kept && r.reasons?.every((x) => x.endsWith("(Circumstantial)"))) r = await tryPage(p);
  rows.push({ page: p, ...r });
  console.log(`${r.kept ? "bfcache" : "reload "}  ${p}${r.reasons ? `  not kept: ${r.reasons.join("; ")}` : ""}`);
}
b.close();
const n = rows.filter((r) => r.kept).length;
console.log(`${n} of ${rows.length} pages come back from memory`);
process.exit(n === rows.length ? 0 : 1);
