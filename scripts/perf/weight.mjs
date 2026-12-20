#!/usr/bin/env node
// What a phone downloads before a public page can run: the gzip size of every script and stylesheet
// the page's HTML names, the legacy `noModule` polyfill left out (modern browsers skip it).
// Same method as docs/perf/2026-11-26-redesign.md, made repeatable (CON-352).
//
//   npx next build && npx next start -p 3115 &
//   node scripts/perf/weight.mjs                 # default pages, http://localhost:3115
//   node scripts/perf/weight.mjs --base https://interyamaison.vercel.app /fr /fr/catalogue
//   node scripts/perf/weight.mjs --budget        # exit 1 when a page is over its budget
//
// Budgets are the ones in docs/quality/METRICS.md.

import { gzipSync } from "node:zlib";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const base = flag("--base") ?? "http://localhost:3115";
const budget = args.includes("--budget");
const pages = args.filter((a) => a.startsWith("/"));

// JS budget per page in KB gzip; CSS is one budget for every page
const JS_BUDGET = { "/fr": 190, "/fr/catalogue": 190, "/fr/produit/miroir-organique-laiton": 249 };
const CSS_BUDGET = 20;
const DEFAULT_PAGES = ["/fr", "/fr/catalogue", "/fr/produit/miroir-organique-laiton", "/fr/panier", "/fr/realisations", "/fr/configurateur"];

const sizes = new Map();
async function gz(url) {
  if (!sizes.has(url)) sizes.set(url, fetch(url).then((r) => r.arrayBuffer()).then((b) => gzipSync(Buffer.from(b), { level: 9 }).length));
  return sizes.get(url);
}

const kb = (n) => (n / 1024).toFixed(1);
let over = false;
for (const page of pages.length ? pages : DEFAULT_PAGES) {
  const res = await fetch(base + page);
  const html = await res.text();
  const tags = html.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  let js = 0;
  let css = 0;
  for (const tag of tags) {
    if (/\bnoModule\b/i.test(tag)) continue;
    const src = tag.match(/\b(?:src|href)="(\/_next\/static\/[^"]+\.(js|css))"/);
    if (!src) continue;
    if (src[2] === "css" && !/rel="stylesheet"/.test(tag)) continue;
    const n = await gz(base + src[1]);
    if (src[2] === "js") js += n; else css += n;
  }
  // chunks the page loads through the React payload rather than a tag
  const named = new Set(tags.map((t) => t.match(/\/_next\/static\/[^"]+\.js/)?.[0]).filter(Boolean));
  for (const u of new Set(html.match(/\/_next\/static\/chunks\/[\w.-]+\.js/g) ?? [])) {
    if (named.has(u)) continue;
    js += await gz(base + u);
  }
  // styles inlined in the HTML (next.config.ts inlineCss): counted like a stylesheet
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) css += gzipSync(Buffer.from(m[1]), { level: 9 }).length;
  const html_gz = gzipSync(Buffer.from(html), { level: 9 }).length;
  const jsMax = JS_BUDGET[page];
  const bad = (jsMax && js / 1024 > jsMax) || css / 1024 > CSS_BUDGET;
  if (bad) over = true;
  console.log(`${bad ? "OVER" : "ok  "} ${page.padEnd(40)} ${res.status}  js ${kb(js).padStart(6)} KB${jsMax ? ` / ${jsMax}` : ""}  css ${kb(css).padStart(5)} KB / ${CSS_BUDGET}  html ${kb(html_gz).padStart(5)} KB`);
}
if (budget && over) process.exit(1);
