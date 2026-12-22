// CON-383: browsing at rising traffic, against a local production build only.
// Vercel allows load tests only on Enterprise with prior approval (docs/runbooks/load.md §3): this
// measures our own server (pages, React page data, the image optimizer as `next start` runs it), not
// Vercel's cache in front of it. Read-only: it never writes.
//
//   npx next build && npx next start -p 3160
//   node scripts/load/browse.mjs http://localhost:3160
const base = process.argv[2] ?? "http://localhost:3160";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) { console.error("refusing: local builds only"); process.exit(2); }

// what a visitor does: pages, a filter's page data, and photos at a phone's sizes
const html = await (await fetch(`${base}/fr/catalogue`)).text();
const products = [...new Set([...html.matchAll(/href="(\/fr\/produit\/[a-z0-9-]+)"/g)].map((m) => m[1]))].slice(0, 6);
const photos = [...new Set([...html.matchAll(/(\/_next\/image\?url=[^"&\s]+&amp;w=)(\d+)(&amp;q=\d+)/g)].map((m) => `${m[1]}828${m[3]}`.replaceAll("&amp;", "&")))].slice(0, 12);
const paths = ["/fr", "/en", "/fr/catalogue", "/fr/catalogue/miroirs", "/fr/catalogue?room=salon", ...products, ...photos];
if (products.length < 3 || photos.length < 6) { console.error(`not enough pages or photos found (${products.length}, ${photos.length})`); process.exit(2); }

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]) : 0; };
const kind = (p) => (p.startsWith("/_next/image") ? "photo" : p.includes("/produit/") ? "product" : "page");

/** `users` visitors at once, each opening paths one after another for `secs` seconds */
async function step(users, secs) {
  const end = Date.now() + secs * 1000;
  const times = { page: [], product: [], photo: [] };
  let errors = 0, n = 0, firstError = "";
  await Promise.all(Array.from({ length: users }, async () => {
    while (Date.now() < end) {
      const p = paths[Math.floor(Math.random() * paths.length)];
      const t = performance.now();
      try {
        const r = await fetch(base + p, { headers: { Accept: p.startsWith("/_next/image") ? "image/avif,image/webp" : "text/html" } });
        await r.arrayBuffer();
        if (!r.ok) { errors++; firstError ||= `${r.status} ${p}`; }
      } catch (e) { errors++; firstError ||= `${e} ${p}`; }
      times[kind(p)].push(performance.now() - t);
      n++;
    }
  }));
  const row = { users, requests: n, perSecond: Math.round(n / secs), errors, firstError };
  for (const [k, v] of Object.entries(times)) row[k] = `p50 ${pct(v, 50)} · p95 ${pct(v, 95)} ms`;
  console.log(JSON.stringify(row));
  return row;
}

console.log(`${paths.length} paths: ${products.length} products, ${photos.length} photos at 828 px`);
const rows = [];
for (const users of [10, 25, 50, 100]) rows.push(await step(users, 15));
const bad = rows.filter((r) => r.errors);
console.log(bad.length ? `errors at ${bad.map((r) => r.users).join(", ")} visitors` : "no errors at any step");
process.exit(bad.length ? 1 : 0);
