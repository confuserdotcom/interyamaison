// Checks what search engines and link previews see, on a running build.
// usage: node scripts/e2e/seo.mjs http://localhost:3112
// Every sitemap address must answer 200, name itself as canonical, list both
// languages, carry a share picture that loads, and not be marked noindex.
// Drafts and the maintenance page must be noindex and absent from the sitemap.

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

const sm = await get("/sitemap.xml");
if (sm.status !== 200 || !sm.type.includes("xml")) fail(`sitemap.xml ${sm.status} ${sm.type}`);
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length === 0) fail("sitemap is empty");
else own.add(new URL(locs[0]).origin);
const hreflangs = [...sm.body.matchAll(/hreflang="([^"]+)"/g)].length;
if (hreflangs !== locs.length * 2) fail(`sitemap has ${hreflangs} hreflang links for ${locs.length} urls (want 2 each)`);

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
