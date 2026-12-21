// What a page's HTML is made of (CON-380): total, the inlined styles (<style>), React's data
// (self.__next_f), and how much of that data repeats the inlined styles.
//   node scripts/perf/html-weight.mjs https://interyamaison.vercel.app [/fr /fr/catalogue …]
import { gzipSync } from "node:zlib";
const [site = "https://interyamaison.vercel.app", ...paths] = process.argv.slice(2);
const list = paths.length ? paths : ["/fr", "/fr/catalogue", "/fr/catalogue/miroirs", "/fr/produit/miroir-organique-laiton", "/fr/atelier"];
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log("page | HTML | gzip | <style> | React data | data repeating styles");
for (const p of list) {
  const html = await (await fetch(`${site}${p}`)).text();
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  const styleBytes = styles.reduce((s, x) => s + x.length, 0);
  const data = [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`); } catch { return ""; } }).join("");
  // a style block counts as repeated when a long piece of it is found again in React's data
  const repeated = styles.filter((s) => s.length > 200 && data.includes(s.slice(0, 200))).reduce((t, s) => t + s.length, 0);
  console.log(`${p} | ${kb(html.length)} | ${kb(gzipSync(html).length)} | ${kb(styleBytes)} | ${kb(data.length)} | ${kb(repeated)}`);
}
