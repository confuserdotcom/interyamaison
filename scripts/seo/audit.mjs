// A harsh look at what search engines and AI answer engines read, page by page (CON-126).
// Crawls every address in sitemap.xml on a running build and prints a markdown report:
// title and description lengths, h1, structured data types, images without alt, words of
// text, internal links, duplicates across pages, and the files AI crawlers look for.
// usage: node scripts/seo/audit.mjs http://localhost:3112 > report.md
// Build with NEXT_PUBLIC_SITE_URL set to that address, so every absolute link can be fetched.

const base = (process.argv[2] ?? "http://localhost:3112").replace(/\/$/, "");
const get = async (path) => {
  const r = await fetch(base + path, { redirect: "manual" });
  return { status: r.status, body: await r.text(), type: r.headers.get("content-type") ?? "" };
};
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;|&#160;/g, " ");
const strip = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (html, re) => { const m = html.match(re); return m ? decode(m[1]) : undefined; };

const sm = await get("/sitemap.xml");
const urls = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

const rows = [];
for (const path of urls) {
  const { status, body: h } = await get(path);
  const main = h.match(/<main[\s\S]*?<\/main>/)?.[0] ?? h;
  const ld = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try { const j = JSON.parse(m[1]); return [j].flat().map((x) => x["@type"]); } catch { return ["(invalid JSON)"]; }
  });
  const imgs = [...h.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  rows.push({
    path, status,
    lang: attr(h, /<html[^>]*\blang="([^"]+)"/),
    title: attr(h, /<title>([^<]*)<\/title>/) ?? "",
    desc: attr(h, /<meta name="description" content="([^"]*)"/) ?? "",
    h1: [...h.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => strip(m[1])),
    h2: (h.match(/<h2\b/g) ?? []).length,
    ld,
    noAlt: imgs.filter((i) => !/\balt=/.test(i)).length,
    imgs: imgs.length,
    words: strip(main).split(" ").filter(Boolean).length,
    links: new Set([...main.matchAll(/href="(\/(?:fr|en)[^"#?]*)"/g)].map((m) => m[1])).size,
  });
}

const dup = (key) => {
  const seen = new Map();
  for (const r of rows) if (r[key]) seen.set(r[key], [...(seen.get(r[key]) ?? []), r.path]);
  return [...seen.entries()].filter(([, ps]) => ps.length > 1);
};
const flag = (r) => [
  r.status !== 200 && `status ${r.status}`,
  r.title.length < 30 && "title short",
  r.title.length > 65 && "title long",
  r.desc.length < 70 && "description short",
  r.desc.length > 160 && "description long",
  r.h1.length !== 1 && `${r.h1.length} h1`,
  r.noAlt && `${r.noAlt} img without alt`,
  r.words < 150 && "thin text",
  !r.ld.length && "no structured data",
].filter(Boolean);

const out = [];
out.push(`# SEO crawl: ${rows.length} pages (${new Date().toISOString().slice(0, 10)})`, "");
for (const f of ["/llms.txt", "/robots.txt", "/sitemap.xml"]) out.push(`- \`${f}\`: ${(await get(f)).status}`);
out.push("", "| Page | Title (len) | Desc len | h1 | Structured data | Words | Links | Flags |", "|---|---|---|---|---|---|---|---|");
for (const r of rows) {
  out.push(`| \`${r.path}\` | ${r.title.replace(/\|/g, "/")} (${r.title.length}) | ${r.desc.length} | ${r.h1.join(" / ").slice(0, 50).replace(/\|/g, "/")} | ${r.ld.join(", ") || "none"} | ${r.words} | ${r.links} | ${flag(r).join(", ")} |`);
}
out.push("", "## Duplicates");
for (const k of ["title", "desc"]) for (const [v, ps] of dup(k)) out.push(`- same ${k} on ${ps.map((p) => `\`${p}\``).join(", ")}: "${v.slice(0, 90)}"`);
const counts = {};
for (const r of rows) for (const f of flag(r)) { const k = f.replace(/^\d+ /, "n "); counts[k] = (counts[k] ?? 0) + 1; }
out.push("", "## Flags, counted", ...Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `- ${k}: ${n} pages`));
console.log(out.join("\n"));
