// How long the first visitor waits for a photo size nobody has asked for yet (CON-379).
// Reads a page's /_next/image addresses, then for each photo finds a size and format nobody has
// asked for yet (Vercel answers x-vercel-cache: MISS), asks for it again (HIT), and prints both
// times to first byte.
//   node scripts/perf/image-first.mjs https://interyamaison.vercel.app/fr/catalogue [photos=12]
// Light on purpose: two requests per photo, one at a time. Vercel resizes from the original, so a
// Supabase photo costs one Supabase read on a MISS; never run it in a loop (CON-259).
const [page = "https://interyamaison.vercel.app/fr/catalogue", n = "12"] = process.argv.slice(2);
const origin = new URL(page).origin;
const html = await (await fetch(page)).text();
const urls = [...new Set([...html.matchAll(/\/_next\/image\?url=([^&"\s]+)/g)].map((m) => decodeURIComponent(m[1].replace(/&amp;/g, "&"))))].slice(0, +n);
if (!urls.length) { console.error("no /_next/image on", page); process.exit(1); }

const ttfb = async (u, accept) => {
  const t = performance.now();
  const r = await fetch(u, { headers: { accept } });
  const first = performance.now() - t;
  await r.arrayBuffer();
  return { ms: Math.round(first), cache: r.headers.get("x-vercel-cache") ?? "?", status: r.status, bytes: +(r.headers.get("content-length") ?? 0) };
};
// the real sizes first (next.config.ts deviceSizes, large to small, both qualities, both formats),
// then Next's small imageSizes: the first combination Vercel answers with MISS is a size nobody had
// asked for yet; the same address again shows the cached time. A photo whose every combination is
// already cached is skipped.
const widths = [2400, 1920, 1440, 1080, 828, 640, 390, 384, 256, 128, 96, 64, 48, 32];
const combos = widths.flatMap((w) => [78, 70].flatMap((q) => [["image/avif", w, q], ["image/webp", w, q]]));
const rows = [];
for (const src of urls) {
  let found = null;
  for (const [accept, w, q] of combos) {
    const u = `${origin}/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=${q}`;
    const a = await ttfb(u, `${accept},*/*`);
    // a width outside next.config.ts images (deviceSizes, imageSizes) is refused with 400: try the next
    if (a.status !== 200) continue;
    if (a.cache !== "MISS") continue;
    found = { w, q, accept, first: a, again: await ttfb(u, `${accept},*/*`) };
    break;
  }
  if (!found) { console.log(`all cached  ${src.slice(0, 70)}`); continue; }
  rows.push(found);
  console.log(`MISS ${String(found.first.ms).padStart(5)} ms  ${found.again.cache.padEnd(5)} ${String(found.again.ms).padStart(5)} ms  w=${found.w} q=${found.q} ${found.accept.slice(6)} ${(found.first.bytes / 1024).toFixed(0)} KB  ${src.slice(0, 60)}`);
}
const med = (xs) => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const miss = rows;
console.log(`\n${urls.length} photos, ${miss.length} measured from a MISS`);
if (miss.length) console.log(`median first (MISS) ${med(miss.map((r) => r.first.ms))} ms, median again ${med(miss.map((r) => r.again.ms))} ms, median extra wait ${med(miss.map((r) => r.first.ms - r.again.ms))} ms`);
