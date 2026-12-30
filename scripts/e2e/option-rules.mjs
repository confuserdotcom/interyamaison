// ADR 0014 in the browser: the test mirror "Lune" has an anti-fog option and one rule (no anti-fog
// on the 60 cm). The buy box keeps the value picked, moves the clashing one, says why, and the
// price, the cart line and the 3D link follow the moved choice. Needs no database: the test data
// in the code is enough.
//   npx next dev -p 3165 && node scripts/e2e/option-rules.mjs http://localhost:3165 390 844 [shots-folder]
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", shots] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const { check, done } = checker();

// pick the n-th radio of a group the way a client does: a click on its label
const pick = async (b, name, n) => {
  await b.ev(`document.querySelectorAll('input[name="${name}"]')[${n}].closest("label").click()`);
  await sleep(300);
};
const picked = (b, name) => b.ev(`[...document.querySelectorAll('input[name="${name}"]')].findIndex((i) => i.checked)`);
// what a screen reader hears: the final price, never the number still counting up
const price = (b) => b.ev(`document.querySelector(".buy-price .sr-only")?.textContent`);
const moved = (b) => b.ev(`document.querySelector(".buy-moved")?.textContent.trim()`);
const digits = (s) => Number(String(s ?? "").replace(/\D/g, ""));

// the atelier stopped making anti-fog (CON-167), the only option with a rule: there is something to check only on a
// catalogue whose Lune still has it. The rules themselves are tested in lib/shop/rules.test.ts
if (!/opt-antifog/.test(await (await fetch(`${base}/fr/produit/miroir-rond-led`)).text())) { console.log("SKIP no product on sale has an option with a rule"); process.exit(0); }
const b = await open(w, h);
try {
  for (const lang of ["fr", "en"]) {
    await b.go(`${base}/${lang}/produit/miroir-rond-led`);
    await b.wait(`document.querySelectorAll('input[name="opt-antifog"]').length === 2`, 30000);
    await b.ev(`localStorage.removeItem("interya-cart-v1")`);
    const priceNow = async () => digits(await price(b));

    check(await picked(b, "variant") === 0 && await picked(b, "opt-antifog") === 0, `${tag} ${lang}: opens on 60 cm without anti-fog`);
    check(!(await moved(b)), `${tag} ${lang}: no note on open`);
    check(await priceNow() === 1490, `${tag} ${lang}: 1490 DH on open`);

    // 80 cm, then anti-fog: allowed, priced by priceFor
    await pick(b, "variant", 1);
    await pick(b, "opt-antifog", 1);
    check(!(await moved(b)), `${tag} ${lang}: 80 cm with anti-fog moves nothing`);
    check(await priceNow() === 2640, `${tag} ${lang}: 80 cm with anti-fog is 2190 + 450`);

    // back to 60 cm: the size stays, anti-fog moves off, the reason shows
    await pick(b, "variant", 0);
    check(await picked(b, "variant") === 0 && await picked(b, "opt-antifog") === 0, `${tag} ${lang}: 60 cm kept, anti-fog moved to without`);
    const note = await moved(b);
    check(lang === "fr" ? /anti-buée commence à Ø 80 cm\..*Anti-buée : Sans\./.test(note) : /Anti-fog starts at Ø 80 cm\..*Anti-fog: Without\./.test(note), `${tag} ${lang}: the reason and what moved (${note})`);
    check(await b.ev(`document.querySelector(".buy-moved").getAttribute("aria-live") === "polite"`), `${tag} ${lang}: the note is read out`);
    check(await priceNow() === 1490, `${tag} ${lang}: price follows the move`);
    if (shots) await b.shot(`${shots}/option-rules-${lang}-${w}.png`, { full: false });

    // anti-fog on the 60 cm: anti-fog stays, the size moves up
    await pick(b, "opt-antifog", 1);
    check(await picked(b, "opt-antifog") === 1 && await picked(b, "variant") === 1, `${tag} ${lang}: anti-fog kept, size moved to 80 cm`);
    check(/80/.test(await moved(b)), `${tag} ${lang}: the note names the new size`);
    check(await priceNow() === 2640, `${tag} ${lang}: 2640 DH after the move`);

    const link = await b.ev(`[...document.querySelectorAll(".buy-links a")].map((a) => a.getAttribute("href")).find((h) => h.includes("configurateur"))`);
    check(/fog=1/.test(link) && /[?&]w=80/.test(link), `${tag} ${lang}: the 3D link carries 80 cm and anti-fog`);

    await b.ev(`document.querySelector(".buy-add").click()`);
    await sleep(500);
    const line = await b.ev(`JSON.parse(localStorage.getItem("interya-cart-v1") ?? "[]").at?.(-1) ?? JSON.parse(localStorage.getItem("interya-cart-v1") ?? "{}").lines?.at(-1)`);
    check(line?.variant === "80" && line?.choices?.antifog === "yes" && line?.unit === 2640, `${tag} ${lang}: the cart holds what the page shows (${JSON.stringify(line && { v: line.variant, c: line.choices, u: line.unit })})`);

    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${lang}: no sideways scroll`);
    const small = await b.ev(`[...document.querySelectorAll(".buybox input[type=radio]")].map((i) => i.closest("label")).filter((l) => l.getBoundingClientRect().height < 44).length`);
    check(small === 0, `${tag} ${lang}: every choice is 44 px tall`);
  }
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
