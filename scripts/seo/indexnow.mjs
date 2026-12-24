// Tells Bing and the other IndexNow engines (not Google) that pages changed, so they read them
// again within days instead of weeks (CON-445). Run it after a change to what the pages say:
//   node scripts/seo/indexnow.mjs                      every page in the sitemap
//   node scripts/seo/indexnow.mjs /fr/catalogue/neons  only these pages
// The key is public by design: serving public/<key>.txt proves the site is ours.
const base = "https://www.interya.ma";
const key = "8634c1caa12b7985aa0e8efd850bad02";

const own = await fetch(`${base}/${key}.txt`);
if (!own.ok || (await own.text()).trim() !== key) throw new Error(`${base}/${key}.txt is not live yet: deploy first`);
const paths = process.argv.slice(2);
const urlList = paths.length
  ? paths.map((p) => new URL(p, base).href)
  : [...(await (await fetch(`${base}/sitemap.xml`)).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const r = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(base).host, key, keyLocation: `${base}/${key}.txt`, urlList }),
});
console.log(`${urlList.length} addresses sent: ${r.status} ${r.statusText}`);
if (![200, 202].includes(r.status)) process.exit(1);
