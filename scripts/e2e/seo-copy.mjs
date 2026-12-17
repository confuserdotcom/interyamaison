// What buyers and answer engines read on the category, product, "create" and "photo" pages
// (CON-283): titles of 45 to 60 characters (products: kind first, Oujda last), descriptions
// of 120 to 155, the "essentials" text with the from price, and questions that open by keyboard
// and are FAQPage data. Also: 44 px targets on phone and no sideways scroll.
//   node scripts/e2e/seo-copy.mjs http://localhost:3112 1440 900 fr
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const tag = `${w}px ${lang}`;
const { check, done } = checker();
const b = await open(w, h);

const meta = () => b.ev(`({ title: document.title, desc: document.querySelector('meta[name="description"]')?.content ?? "" })`);
const faqLd = () => b.ev(`[...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => [JSON.parse(s.textContent)].flat()).find((x) => x["@type"] === "FAQPage")?.mainEntity?.length ?? 0`);

async function block(path, words) {
  await b.go(`${base}/${lang}${path}`);
  const m = await meta();
  check(m.title.length >= 45 && m.title.length <= 60, `${tag} ${path}: title ${m.title.length} characters (${m.title})`);
  check(m.desc.length >= 120 && m.desc.length <= 155, `${tag} ${path}: description ${m.desc.length} characters`);
  check(await b.wait("!!document.querySelector('[data-seo-about] .faq-item')"), `${tag} ${path}: the essentials and questions are on the page`);
  const text = await b.ev("document.querySelector('[data-seo-about] .seo-about-text').textContent");
  check(words.test(text), `${tag} ${path}: the text says ${words}`);
  const n = await b.ev("document.querySelectorAll('[data-seo-about] .faq-item').length");
  check(n >= 3 && (await faqLd()) === n, `${tag} ${path}: ${n} questions, each in the FAQPage data`);
  // a question opens by keyboard, as a person tabbing through does
  await b.ev("document.querySelector('[data-seo-about] .faq-item summary').focus()");
  await b.key("Enter");
  check(await b.wait("document.querySelector('[data-seo-about] .faq-item').open"), `${tag} ${path}: Enter opens the first question`);
  if (phone) {
    const small = await b.ev("[...document.querySelectorAll('[data-seo-about] summary')].filter((s) => s.getBoundingClientRect().height < 44).length");
    check(small === 0, `${tag} ${path}: every question is at least 44 px tall`);
  }
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} ${path}: no sideways scroll`);
  await b.ev("document.querySelector('[data-seo-about]').scrollIntoView({ block: 'start' })");
  await sleep(900); // the page scrolls smoothly: let it land before the picture
  await b.shot(`${process.env.TMPDIR ?? "/tmp"}/seo-copy${path.replace(/\//g, "-")}-${w}-${lang}.png`);
}

try {
  const fr = lang === "fr";
  await block("/catalogue/miroirs", fr ? /dès [\d\s  ]+DH/ : /from [\d,]+\sDH/);
  await block("/catalogue/neons", fr ? /Oujda/ : /Oujda/);
  await block("/creer", fr ? /centimètre/ : /centimetre/);
  await block("/photo", fr ? /WhatsApp/ : /WhatsApp/);

  await b.go(`${base}/${lang}/produit/miroir-organique-laiton`);
  const m = await meta();
  check(new RegExp(`^${fr ? "Miroir organique" : "Organic mirror"} Sable — .+, Oujda( \\| Interya)?$`).test(m.title), `${tag} product: title leads with the kind and ends in Oujda (${m.title})`);
  check(m.desc.length >= 120 && m.desc.length <= 155, `${tag} product: description ${m.desc.length} characters`);
} finally {
  await b.close();
}
process.exit(done() ? 1 : 0);
