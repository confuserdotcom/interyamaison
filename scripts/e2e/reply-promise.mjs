// The WhatsApp reply promise on a product page (CON-390), against a running build:
//   node scripts/e2e/reply-promise.mjs http://localhost:3112 390 844 fr
// The browser's clock is set to two moments in Oujda: a Monday at 11:00 (open: the promised hours)
// and a Thursday at 21:00 (closed, and Friday too: back on Saturday). The line sits right under the
// WhatsApp link, and the page has no sideways scroll.
import { checker, open } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const tag = `${W}px ${lang}`;
const { check, done } = checker();
const fr = lang === "fr";

// Oujda's wall clock to an instant, from the browser's own time-zone data
const pinClock = (local) => `(() => {
  const guess = new Date("${local}Z");
  const shown = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(guess).replace(" ", "T");
  const t = guess.getTime() - (new Date(shown + "Z").getTime() - guess.getTime());
  Date.now = () => t;
})();`;

for (const [when, local, expect] of [
  ["Monday 11:00", "2026-12-21T11:00:00", fr ? /^On vous répond sur WhatsApp en moins de \d+ h\.$/ : /^We reply on WhatsApp within \d+ hours\.$/],
  ["Thursday 21:00", "2026-12-24T21:00:00", fr ? /^L’atelier est fermé : on vous répond samedi dès 10 h 30\.$/ : /^The atelier is closed: we reply on Saturday from 10:30 am\.$/],
]) {
  const b = await open(+W, +H);
  await b.send("Page.addScriptToEvaluateOnNewDocument", { source: pinClock(local) });
  await b.go(`${base}/${lang}/produit/miroir-organique-laiton`, { wait: 3000 });
  const r = await b.ev(`(() => { const p = document.querySelector('[data-reply]'); return { text: p?.textContent ?? null, state: p?.dataset.reply, afterWa: !!p && !!p.previousElementSibling?.querySelector('a[href*="wa.me"]'), wide: document.documentElement.scrollWidth > innerWidth }; })()`);
  check(expect.test(r.text ?? ""), `${tag} ${when}: « ${r.text} »`);
  check(r.afterWa, `${tag} ${when}: right under the WhatsApp link`);
  check(!r.wide, `${tag} ${when}: no sideways scroll`);
  check(b.errors.length === 0, `${tag} ${when}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
  b.close();
}
process.exit(done() ? 1 : 0);
