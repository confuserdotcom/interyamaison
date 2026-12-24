// An address that leads nowhere still answers as Interya, in the visitor's language (CON-446).
// usage: node scripts/e2e/not-found.mjs http://localhost:3112 [width] [height]   (needs a running build)
// Each wrong address: HTTP 404, our page and never Next's bare black one, the right language and tab
// title, noindex, no sideways scroll, buttons a thumb can hit, and ways on that open.
import { checker, open } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const { check, done } = checker();
const b = await open(+W, +H);

const H1 = { fr: "Ce cadre est vide.", en: "This frame is empty.", link: "Ce lien ne s'ouvre pas." };
const TITLE = { fr: "Page introuvable — Interya", en: "Page not found — Interya" };
const no = "0".repeat(64);
const cases = [
  ["/nope", "fr"], ["/nope/a/b", "fr"], ["/nope/catalogue", "fr"], ["/fr/nope", "fr"], ["/fr/a/b/c", "fr"], ["/fr/produit/nope", "fr"],
  ["/en/nope", "en"], ["/en/a/b/c", "en"], ["/en/catalogue/nope", "en"], ["/en/produit/nope", "en"], ["/en/pieces/nope", "en"],
  ["/en/legal/nope", "en"], ["/en/journal/nope", "en"], ["/en/design/nope", "en"], ["/en/commande/nope", "en"],
  ["/suivi/nope", "link"], [`/suivi/${no}`, "link"], ["/payer/nope", "link"], [`/payer/${no}`, "link"],
];
const answers = await Promise.all(cases.map(async ([path]) => (await fetch(root + path)).status));
for (const [i, [path, kind]] of cases.entries()) {
  check(answers[i] === 404, `${path} answers 404 (${answers[i]})`);
  await b.go(root + path, { wait: 0 });
  await b.wait(`document.readyState === "complete" && !!document.querySelector("h1")`);
  const p = await b.ev(`(() => {
    const m = document.querySelector("[data-not-found]");
    return {
      kind: m?.dataset.notFound, h1: document.querySelector("h1")?.textContent, title: document.title, lang: document.documentElement.lang,
      noindex: [...document.querySelectorAll('meta[name="robots"]')].some((x) => x.content.includes("noindex")),
      wide: document.documentElement.scrollWidth > innerWidth,
      links: [...(m?.querySelectorAll("a") ?? [])].map((a) => ({ href: a.getAttribute("href"), h: a.getBoundingClientRect().height })),
    };
  })()`);
  check(p.kind === kind && p.h1 === H1[kind], `${path} shows our page, "${H1[kind]}" (got "${p.h1}")`);
  check(p.lang === (kind === "en" ? "en" : "fr"), `${path} says it is in ${kind === "en" ? "English" : "French"} (${p.lang})`);
  if (TITLE[kind]) check(p.title === TITLE[kind], `${path} tab title (${p.title})`);
  check(p.noindex, `${path} is noindex`);
  check(!p.wide, `${path} does not scroll sideways`);
  check(p.links.length === 2 && p.links.every((l) => l.h >= 44), `${path} has two ways on, 44 px or taller (${JSON.stringify(p.links)})`);
}

// the ways on lead to pages in the same language
for (const lang of ["fr", "en"]) {
  for (const to of [`/${lang}`, `/${lang}/catalogue`]) check((await fetch(root + to)).status === 200, `${to} opens`);
  await b.go(`${root}/${lang}/nope`);
  await b.ev(`document.querySelector('[data-not-found] a[href="/${lang}/catalogue"]').click()`);
  let at = "";
  for (let i = 0; i < 40 && at !== `/${lang}/catalogue`; i++) { await new Promise((r) => setTimeout(r, 250)); at = await b.ev("location.pathname"); }
  check(at === `/${lang}/catalogue`, `the catalogue button works in ${lang} (${at})`);
}

const errs = b.errors.filter((e) => !/DevTools|_vercel|Failed to load resource/.test(e));
check(errs.length === 0, `no script errors${errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""}`);
b.close();
process.exit(done() ? 1 : 0);
