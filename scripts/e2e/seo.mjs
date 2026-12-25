// Checks what search engines and link previews see, on a running build.
// usage: node scripts/e2e/seo.mjs http://localhost:3112
// Every sitemap address must answer 200, name itself as canonical, list both
// languages, carry a share picture that loads, and not be marked noindex.
// Drafts and the maintenance page must be noindex and absent from the sitemap.
// Structured data (CON-445): every block parses, the shop and the site are there once under one
// id, and each kind of page carries its own (Product with priced offers, breadcrumbs, article).
import { AI_SEARCH_BOTS, allowed } from "../seo/robots.mjs";

const base = (process.argv[2] ?? "http://localhost:3112").replace(/\/$/, "");
const fails = [];
const fail = (m) => fails.push(m);
const get = async (path) => {
  const r = await fetch(base + path, { redirect: "manual" });
  return { status: r.status, body: await r.text(), type: r.headers.get("content-type") ?? "" };
};
const attr = (html, re) => html.match(re)?.[1];
const local = (url) => new URL(url).pathname;
const own = new Set([new URL(base).origin]); // plus the address the build gives itself, read from the sitemap

const robots = await get("/robots.txt");
if (robots.status !== 200) fail(`robots.txt ${robots.status}`);
console.log("robots.txt:\n" + robots.body.trim().replace(/^/gm, "  "));

if (/^Sitemap:/m.test(robots.body)) {
  // the real domain is set: AI search must be let in by name, and kept out of the admin
  for (const bot of AI_SEARCH_BOTS) {
    if (!new RegExp(`^User-Agent: ${bot}$`, "im").test(robots.body)) fail(`robots.txt does not name ${bot}`);
    if (!allowed(robots.body, bot, "/fr")) fail(`robots.txt keeps ${bot} out of /fr`);
    if (allowed(robots.body, bot, "/admin")) fail(`robots.txt lets ${bot} into /admin`);
  }
}

const sm = await get("/sitemap.xml");
if (sm.status !== 200 || !sm.type.includes("xml")) fail(`sitemap.xml ${sm.status} ${sm.type}`);
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length === 0) fail("sitemap is empty");
else own.add(new URL(locs[0]).origin);
const hreflangs = [...sm.body.matchAll(/hreflang="([^"]+)"/g)].length;
if (hreflangs !== locs.length * 2) fail(`sitemap has ${hreflangs} hreflang links for ${locs.length} urls (want 2 each)`);

/** the pages that say where they sit in the site */
const CRUMBS = new Set(["catalogue", "produit", "atelier", "sur-mesure", "professionnels", "cliniques", "showroom", "faq", "livraison", "entretien", "contact"]);

for (const url of locs) {
  const path = local(url);
  const page = await get(path);
  const h = page.body;
  if (page.status !== 200) { fail(`${path} answered ${page.status}`); continue; }
  const canonical = attr(h, /<link rel="canonical" href="([^"]+)"/);
  if (canonical !== url) fail(`${path} canonical is ${canonical}`);
  for (const lang of ["fr", "en", "x-default"])
    if (!new RegExp(`<link rel="alternate" hrefLang="${lang}"`, "i").test(h)) fail(`${path} lacks hreflang ${lang}`);
  if (/<meta name="robots" content="[^"]*noindex/.test(h)) fail(`${path} is in the sitemap but noindex`);
  const title = attr(h, /<title>([^<]+)<\/title>/);
  const desc = attr(h, /<meta name="description" content="([^"]+)"/);
  if (!title || !desc) fail(`${path} lacks a title or description`);
  if (attr(h, /<meta property="og:title" content="([^"]+)"/) !== title) fail(`${path} og:title differs from <title>`);
  if (attr(h, /<meta property="og:url" content="([^"]+)"/) !== url) fail(`${path} og:url is not the page`);
  const img = attr(h, /<meta property="og:image" content="([^"]+)"/);
  if (!img) fail(`${path} has no og:image`);
  else {
    // a photo uploaded in the admin lives on Supabase's address, not ours
    const r = await fetch(own.has(new URL(img).origin) ? base + local(img) : img);
    if (r.status !== 200 || !(r.headers.get("content-type") ?? "").startsWith("image/")) fail(`${path} og:image ${img} answered ${r.status}`);
  }
  if (!attr(h, /<meta property="og:image:alt" content="([^"]+)"/)) fail(`${path} og:image has no alt`);
  if (attr(h, /<meta name="twitter:card" content="([^"]+)"/) !== "summary_large_image") fail(`${path} twitter card missing`);
  if ((h.match(/<h1[\s>]/g) ?? []).length !== 1) fail(`${path} does not have exactly one h1`);
  if (/<img(?![^>]*\balt=)[^>]*>/.test(h)) fail(`${path} has an image without alt`);

  let ld = [];
  try {
    ld = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => [JSON.parse(m[1])].flat());
  } catch (e) { fail(`${path} structured data does not parse: ${e.message}`); }
  const of = (type) => ld.filter((x) => x["@type"] === type);
  const [shop] = of("HomeGoodsStore");
  if (of("HomeGoodsStore").length !== 1 || !shop["@id"] || !shop.telephone || !shop.address?.streetAddress) fail(`${path} shop data missing or incomplete`);
  if (of("WebSite").length !== 1 || of("WebSite")[0].publisher?.["@id"] !== shop?.["@id"]) fail(`${path} site data is not tied to the shop`);
  const kind = path.split("/")[2] ?? "";
  if (kind === "produit") {
    const [p] = of("Product");
    // a piece priced on request has no price to give a search engine, and must not claim one
    if (/data-quote/.test(h)) { if (!p || p.offers) fail(`${path} is priced on request, yet its data has an offer`); }
    else if (!p?.offers?.length || !p.offers.every((o) => o.price > 0 && o.priceCurrency === "MAD" && o.seller?.["@id"] === shop?.["@id"])) fail(`${path} product data lacks priced offers from the shop`);
  }
  if (kind === "journal" && path.split("/")[3] && of("Article")[0]?.publisher?.["@id"] !== shop?.["@id"]) fail(`${path} article has no publisher`);
  const crumbs = of("BreadcrumbList")[0]?.itemListElement;
  if ((CRUMBS.has(kind) || (kind === "pieces" && path.split("/")[3])) && crumbs?.at(-1)?.item !== url) fail(`${path} breadcrumbs missing or not ending on the page`);
}
console.log(`checked ${locs.length} sitemap pages`);

for (const path of ["/fr/maintenance", "/en/maintenance"]) {
  if (locs.some((u) => local(u) === path)) fail(`${path} is in the sitemap`);
  if (!/<meta name="robots" content="[^"]*noindex/.test((await get(path)).body)) fail(`${path} is not noindex`);
}
for (const m of sm.body.matchAll(/journal\/([a-z0-9-]+)/g)) console.log(`  reviewed article in sitemap: ${m[1]}`);
const journal = await get("/fr/journal");
const draftLinks = [...journal.body.matchAll(/href="\/fr\/journal\/([a-z0-9-]+)"/g)].map((m) => m[1]);
for (const slug of new Set(draftLinks)) {
  const inSitemap = locs.some((u) => u.endsWith(`/journal/${slug}`));
  const noindex = /<meta name="robots" content="[^"]*noindex/.test((await get(`/fr/journal/${slug}`)).body);
  if (inSitemap === noindex) fail(`/fr/journal/${slug}: in sitemap=${inSitemap} but noindex=${noindex}`);
}

if (fails.length) {
  console.error(`\n${fails.length} problem(s):\n- ` + fails.join("\n- "));
  process.exit(1);
}
console.log("seo: all good");
