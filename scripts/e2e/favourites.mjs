// Favourites and "recently seen", kept on the phone with no account (CON-389). Against a running build:
//   node scripts/e2e/favourites.mjs http://localhost:3112 390 844 fr
// A heart saves a piece and survives a reload; « Mes favoris » lists it at today's price, never at a
// price planted in storage; a kept piece no longer sold says so; removing works; the last pieces
// opened show under « Vus récemment »; the heart is a 44 px button that works from the keyboard.
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const fr = lang === "fr";
const tag = `${W}px ${lang}`;
const { check, done } = checker();
const b = await open(+W, +H);
const FAVS = "interya-favs-v1";
const stored = () => b.ev(`localStorage.getItem("${FAVS}")`);

try {
  await b.go(`${base}/${lang}/catalogue`, { wait: 2000 });
  await b.ev("localStorage.clear(); true");
  await b.go(`${base}/${lang}/catalogue`, { wait: 2000 });
  check(!(await b.ev("!!document.querySelector('[data-fav-link]')")), `${tag}: no favourites link in the header before there is one`);

  // the first card's heart: a real button beside the link, 44 px, named after the piece
  const first = await b.ev(`(() => { const h = document.querySelector('.cgrid [data-fav]'); const r = h.getBoundingClientRect(); return { slug: h.dataset.fav, label: h.getAttribute('aria-label'), pressed: h.getAttribute('aria-pressed'), w: r.width, h: r.height, inLink: !!h.closest('a') }; })()`);
  check(first.w >= 44 && first.h >= 44 && !first.inLink, `${tag}: the heart is a 44 px button, not inside the card's link (${first.w}×${first.h})`);
  check(first.pressed === "false" && new RegExp(fr ? "^Ajouter .+ aux favoris$" : "^Add .+ to favourites$").test(first.label), `${tag}: it says what it does (${first.label})`);
  // by keyboard, as a person tabbing through does
  await b.ev(`document.querySelector('[data-fav="${first.slug}"]').focus(); true`);
  await b.key("Enter");
  await sleep(300);
  check((await b.ev(`document.querySelector('[data-fav="${first.slug}"]').getAttribute('aria-pressed')`)) === "true", `${tag}: Enter on the heart keeps the piece`);
  check((await b.ev("document.querySelector('[data-fav-link]')?.textContent.trim()")) === "1", `${tag}: the header shows one favourite`);
  const kept = JSON.parse(await stored());
  check(kept.length === 1 && kept[0].slug === first.slug && Object.keys(kept[0]).every((k) => ["slug", "name", "at"].includes(k)), `${tag}: the phone keeps the slug, the name and the date, no price (${Object.keys(kept[0]).join(", ")})`);

  await b.go(`${base}/${lang}/catalogue`, { wait: 2000 });
  check((await b.ev(`document.querySelector('[data-fav="${first.slug}"]').getAttribute('aria-pressed')`)) === "true", `${tag}: still kept after a reload`);
  const cataloguePrice = await b.ev(`document.querySelector('[data-fav="${first.slug}"]').closest('.pcard-cell').querySelector('.pcard-meta').textContent`);

  // a planted price and a piece no longer sold: the list shows today's price, and says the other is gone
  await b.ev(`localStorage.setItem("${FAVS}", JSON.stringify([{ slug: "${first.slug}", name: "X", at: 2, price: 1, unit: 1 }, { slug: "piece-plus-vendue", name: "Ancienne pièce", at: 1 }])); true`);
  await b.go(`${base}/${lang}/favoris`, { wait: 2500 });
  const list = await b.ev(`({ items: [...document.querySelectorAll('[data-fav-item]')].map((e) => e.dataset.favItem), meta: document.querySelector('[data-fav-item] .pcard-meta')?.textContent, gone: [...document.querySelectorAll('[data-fav-gone]')].map((e) => e.textContent), h1: document.querySelector('h1')?.textContent, noindex: !!document.querySelector('meta[name="robots"][content*="noindex"]') })`);
  check(list.h1 === (fr ? "Mes favoris" : "My favourites") && list.noindex, `${tag}: « ${list.h1} », kept out of search engines`);
  check(list.items.join() === first.slug && list.meta === cataloguePrice, `${tag}: the kept piece at today's price, the same as the catalogue's (${list.meta})`);
  check(!/\b1\s?DH\b/.test(list.meta ?? ""), `${tag}: never the price planted in storage`);
  check(list.gone.length === 1 && list.gone[0].includes("Ancienne pièce") && list.gone[0].includes(fr ? "n’est plus vendue" : "no longer sold"), `${tag}: a piece no longer sold says so (${list.gone[0]?.slice(0, 60)})`);

  // removing: the gone piece from the list, the other by its heart
  await b.click("[data-fav-gone] .fav-drop");
  await sleep(300);
  check((await b.ev("document.querySelectorAll('[data-fav-gone]').length")) === 0, `${tag}: « ${fr ? "Retirer de la liste" : "Remove from the list"} » takes it away`);
  await b.click(`[data-fav-item] [data-fav]`);
  await sleep(300);
  check(await b.ev("!!document.querySelector('[data-fav-empty]') && !document.querySelector('[data-fav-link]')"), `${tag}: the last heart empties the list, and the header link goes`);
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: favourites page, no sideways scroll`);

  // recently seen: two product pages, then the second one and the catalogue show the first
  const slugs = await b.ev(`fetch("/${lang}/catalogue").then((r) => r.text()).then((h) => [...new Set([...h.matchAll(/\\/${lang}\\/produit\\/([a-z0-9-]+)/g)].map((m) => m[1]))].slice(0, 2))`);
  await b.go(`${base}/${lang}/produit/${slugs[0]}`, { wait: 2000 });
  check(!(await b.ev("!!document.querySelector('[data-recent]')")), `${tag}: the first product page shows no « Vus récemment » yet`);
  check(await b.ev("!!document.querySelector('.product-head [data-fav]')"), `${tag}: the product page has its heart`);
  await b.go(`${base}/${lang}/produit/${slugs[1]}`, { wait: 2000 });
  const recent = await b.ev(`({ h: document.querySelector('#recent-h')?.textContent, items: [...document.querySelectorAll('[data-recent-item]')].map((e) => e.dataset.recentItem) })`);
  check(recent.h === (fr ? "Vus récemment" : "Recently seen") && recent.items.join() === slugs[0], `${tag}: the second page shows the first under « ${recent.h} », not itself (${recent.items.join()})`);
  await b.go(`${base}/${lang}/catalogue`, { wait: 2000 });
  check((await b.ev("[...document.querySelectorAll('[data-recent-item]')].map((e) => e.dataset.recentItem).join()")) === `${slugs[1]},${slugs[0]}`, `${tag}: the catalogue shows both, newest first`);
  const seen = JSON.parse(await b.ev(`localStorage.getItem("interya-seen-v1")`));
  check(seen.every((s) => !Object.keys(s).some((k) => /price|unit|amount/i.test(k))), `${tag}: « Vus récemment » keeps no price either`);
  check(b.errors.length === 0, `${tag}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
