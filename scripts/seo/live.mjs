// What only the live site can show (CON-445): the hosting lets search and AI crawlers in, the
// addresses lead to one place, and nothing public is marked "do not index".
//   node scripts/seo/live.mjs https://www.interya.ma
// It borrows the crawlers' names, not their network addresses: it catches a block by name, a
// challenge page or a wrong robots.txt, not a block by address. Runs weekly (.github/workflows/seo-live.yml).
import { AI_SEARCH_BOTS, allowed } from "./robots.mjs";

const base = (process.argv[2] ?? "https://www.interya.ma").replace(/\/$/, "");
const host = new URL(base).host;
const OLD = "https://interyamaison.vercel.app";
const fails = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) fails.push(what); };
const get = (url, ua = "Mozilla/5.0 (compatible; interya-seo-check)") =>
  fetch(url, { redirect: "manual", headers: { "user-agent": ua }, signal: AbortSignal.timeout(20_000) });

const robots = await (await get(`${base}/robots.txt`)).text();
const PAGES = ["/fr", "/en", "/fr/catalogue/miroirs", "/fr/showroom"];
for (const bot of ["Googlebot", "bingbot", ...AI_SEARCH_BOTS]) {
  const bad = [];
  for (const path of PAGES) {
    const r = await get(base + path, `Mozilla/5.0 (compatible; ${bot}/1.0)`);
    const html = await r.text();
    if (r.status !== 200) bad.push(`${path} answered ${r.status}`);
    else if (r.headers.get("x-vercel-mitigated")) bad.push(`${path} is behind a challenge`);
    else if (/noindex/i.test(r.headers.get("x-robots-tag") ?? "") || /<meta name="robots" content="[^"]*noindex/.test(html)) bad.push(`${path} is noindex`);
    else if (!/<h1[\s>]/.test(html) || !html.includes("application/ld+json")) bad.push(`${path} has no content without scripts`);
    if (!allowed(robots, bot, path)) bad.push(`robots.txt refuses ${path}`);
  }
  check(!bad.length, `${bot} reads ${PAGES.length} pages${bad.length ? `: ${bad.join("; ")}` : ""}`);
}
check(!allowed(robots, "OAI-SearchBot", "/admin"), "robots.txt keeps the admin out");
check(robots.includes(`Sitemap: ${base}/sitemap.xml`), "robots.txt names the sitemap");

const leads = async (from, to) => {
  const r = await get(from);
  check([301, 308].includes(r.status) && new URL(r.headers.get("location") ?? "", from).href === to, `${from} moves for good to ${to} (${r.status} ${r.headers.get("location")})`);
};
await leads(`${base}/`, `${base}/fr`);
if (host === "www.interya.ma") {
  await leads("https://interya.ma/fr/showroom", `${base}/fr/showroom`);
  await leads(`${OLD}/fr/showroom`, `${base}/fr/showroom`);
}
const none = await get(`${base}/fr/produit/n-existe-pas`);
check(none.status === 404, `an unknown product answers 404 (${none.status})`);
const llms = await get(`${base}/llms.txt`);
check(llms.status === 200 && (await llms.text()).includes(base), "llms.txt is served with this address");

if (fails.length) { console.error(`\n${fails.length} problem(s)`); process.exit(1); }
console.log("\nseo live: all good");
