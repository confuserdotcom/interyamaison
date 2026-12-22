// Opens every page of the sitemap in headless Chrome, the way a visitor would,
// and checks the basics a person or a screen reader runs into first.
// usage: [CPU=4] node scripts/e2e/pages.mjs http://localhost:3112 [width] [height]
// Needs a running build. Chrome is found automatically, or set CHROME=/path.
//
// On every page: no script error, no sideways scrolling, exactly one h1, a
// lang attribute, every picture has alt text (empty is fine for decoration),
// every form field and button has a name, no duplicate ids, and every
// same-page anchor (#x) has a target, at most one neon line and no uppercase
// title (CON-372). Then every internal address linked from
// any page must answer 200.
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "1440", H = "900"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();

const sitemap = await (await fetch(`${root}/sitemap.xml`)).text();
const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
// pages kept out of the sitemap still need to work
paths.push("/fr/journal", "/en/journal", "/fr/maintenance");
console.log(`${paths.length} pages at ${W}×${H}`);

const audit = `(() => {
  const name = (el) => {
    const by = el.getAttribute("aria-labelledby");
    if (by) return by.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label").trim();
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return l.textContent.trim(); }
    const wrap = el.closest("label"); if (wrap) return wrap.textContent.trim();
    if (el.tagName === "BUTTON" || el.getAttribute("role") === "button") return (el.textContent || el.querySelector("img,svg")?.getAttribute("aria-label") || "").trim() || el.title;
    return el.title || "";
  };
  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden";
  const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
  const dupIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const anchors = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href").slice(1)).filter((id) => id && !document.getElementById(decodeURIComponent(id)));
  const links = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")).filter((h) => h.startsWith("/") && !h.startsWith("//"));
  const anchorsElsewhere = links.filter((h) => h.includes("#"));
  return {
    lang: document.documentElement.lang,
    h1: document.querySelectorAll("h1").length,
    overflow: document.documentElement.scrollWidth - innerWidth,
    noAlt: [...document.querySelectorAll("img:not([alt])")].map((i) => i.src.split("/").pop()).slice(0, 5),
    // CON-370: on a phone, a catalogue page shows a full row of pieces (photo, name, price) on its first screen
    fold: innerWidth <= 600 && document.querySelector(".cat-hero") && document.querySelector(".cgrid .pcard") && scrollY === 0 ? Math.round(document.querySelector(".cgrid .pcard").getBoundingClientRect().bottom - innerHeight) : null,
    // CON-365: a card's photos sit on their colour while they load, and no loaded photo stays hidden;
    // a hidden one says how it was loaded and where it sits, so a rare failure tells why (CON-403)
    noBg: [...document.querySelectorAll(".pcard-img .pic")].filter((x) => !x.style.backgroundColor).map((x) => x.querySelector("img")?.src.split("/").pop()).slice(0, 5),
    stuck: [...document.querySelectorAll(".pic img:not([data-in])")].filter((i) => i.complete && i.naturalWidth > 0).map((i) => (i.currentSrc || i.src).split("/").pop() + " (" + [i.currentSrc ? "" : "no currentSrc", i.loading, i.closest(".pcard-b") ? "hover photo" : "", Math.round(i.getBoundingClientRect().top) + "px from top"].filter(Boolean).join(", ") + ")").slice(0, 5),
    unnamedFields: [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter((e) => visible(e) && !name(e)).map((e) => e.outerHTML.slice(0, 80)).slice(0, 5),
    unnamedButtons: [...document.querySelectorAll("button,[role=button]")].filter((e) => visible(e) && !name(e)).map((e) => e.outerHTML.slice(0, 80)).slice(0, 5),
    // CON-372: the neon line is the page's signature, once at most; page and section titles are in sentence case
    neon: document.querySelectorAll(".neon-line").length,
    shouting: [...document.querySelectorAll("main h1, main h2")].filter((e) => visible(e) && getComputedStyle(e).textTransform === "uppercase").map((e) => e.textContent.trim().slice(0, 40)).slice(0, 5),
    dupIds, anchors, links, anchorsElsewhere,
  };
})()`;

const b = await open(+W, +H);
// CPU=4 runs the pages on a CPU four times slower, as on a busy CI runner or a mid-range phone (CON-403)
if (process.env.CPU) await b.send("Emulation.setCPUThrottlingRate", { rate: +process.env.CPU });
const linked = new Set();
const crossAnchors = new Set();
for (const p of paths) {
  b.errors.length = 0;
  // wait for the load event instead of a fixed pause: 78 page loads add up in CI
  await b.send("Page.navigate", { url: root + p });
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    const st = (await b.send("Runtime.evaluate", { expression: "location.href + ' ' + document.readyState", returnByValue: true }))?.result?.value ?? "";
    if (st.startsWith(root + p) && st.endsWith("complete")) break;
  }
  await sleep(400);
  // walk down the page once so anything that appears on scroll is in the DOM
  const walked = await b.send("Runtime.evaluate", { expression: "(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); return true; })()", returnByValue: true, awaitPromise: true });
  if (!walked?.result) console.log(`  (could not scroll ${p}: ${JSON.stringify(walked).slice(0, 200)})`);
  await sleep(300);
  // SELFTEST=1 plants one of each defect, to prove the audit catches them
  if (process.env.SELFTEST) await b.send("Runtime.evaluate", { expression: `document.body.insertAdjacentHTML("beforeend", '<h1>x</h1><img src="/x.png"><input id="dup"><b id="dup"></b><button></button><a href="#nowhere">x</a><div style="width:5000px;height:1px"></div>')` });
  const read = async () => (await b.send("Runtime.evaluate", { expression: audit, returnByValue: true }))?.result?.value;
  const r = (await read()) ?? (await sleep(1000), await read());
  // a photo that has only just loaded may not have had its load event yet on a busy runner: one
  // still hidden a second later is the real fault (CON-365)
  if (r?.stuck.length) { await sleep(1000); r.stuck = (await read())?.stuck ?? r.stuck; }
  if (!r) { check(false, `${p} could not be read`); continue; }
  const problems = [];
  if (!r.lang) problems.push("no lang");
  if (r.h1 !== 1) problems.push(`${r.h1} h1`);
  if (r.overflow > 1) problems.push(`scrolls sideways by ${r.overflow}px`);
  if (r.noAlt.length) problems.push(`img without alt: ${r.noAlt.join(", ")}`);
  if (r.fold > 0) problems.push(`the first row of pieces ends ${r.fold}px below the first screen`);
  if (r.noBg.length) problems.push(`card photo without its colour: ${r.noBg.join(", ")}`);
  if (r.stuck.length) problems.push(`loaded photo still hidden: ${r.stuck.join(", ")}`);
  if (r.unnamedFields.length) problems.push(`field without a name: ${r.unnamedFields.join(" | ")}`);
  if (r.unnamedButtons.length) problems.push(`button without a name: ${r.unnamedButtons.join(" | ")}`);
  if (r.neon > 1) problems.push(`${r.neon} neon lines (the signature is once per page)`);
  if (r.shouting.length) problems.push(`uppercase title: ${r.shouting.join(" | ")}`);
  if (r.dupIds.length) problems.push(`duplicate ids: ${r.dupIds.join(", ")}`);
  if (r.anchors.length) problems.push(`#anchors with no target: ${[...new Set(r.anchors)].join(", ")}`);
  const errs = b.errors.filter((e) => !/Download the React DevTools/.test(e));
  if (errs.length) problems.push(`errors: ${errs.slice(0, 3).join(" | ")}`);
  check(problems.length === 0, `${p}${problems.length ? " — " + problems.join("; ") : ""}`);
  for (const l of r.links) linked.add(l.split("#")[0].split("?")[0]);
  for (const l of r.anchorsElsewhere) crossAnchors.add(l);
}
b.close();

// every internal address linked from any page answers
for (const l of [...linked].sort()) {
  const res = await fetch(root + l, { redirect: "follow" });
  if (res.status !== 200) check(false, `link ${l} answered ${res.status}`);
}
console.log(`${linked.size} internal addresses linked`);

// "/fr#sur-mesure" style links land on a real section
for (const l of crossAnchors) {
  const [path, id] = l.split("#");
  const html = await (await fetch(root + path.split("?")[0])).text();
  if (id && !html.includes(`id="${id}"`)) check(false, `link ${l}: no #${id} on that page`);
}
console.log(`${crossAnchors.size} links to a section of another page`);

process.exit(done() ? 1 : 0);
