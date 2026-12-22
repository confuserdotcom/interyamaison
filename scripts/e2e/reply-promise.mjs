// The WhatsApp reply promise under the order button, and the atelier clips slot (CON-390). Against a
// running build:
//   node scripts/e2e/reply-promise.mjs http://localhost:3112 390 844 fr [shots-dir]
// The browser's clock is set to moments in Oujda (inside the hours, the midday break, Thursday night
// before the closed Friday) and the line must say what lib/shop/replyPromise.ts promises for each,
// read by the WhatsApp link, with no layout shift when it fills in. With no clip filmed yet, the
// clips slot renders nothing. Nothing is ever sent: the page only shows text.
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr", shots] = process.argv.slice(2);
const fr = lang === "fr";
const tag = `${W}px ${lang}`;
const { check, done } = checker();
const b = await open(+W, +H);

// Oujda wall time to an instant, through the browser's own time zone data
const instant = (local) => b.ev(`(() => { for (let h = -3; h <= 3; h++) { const d = new Date(new Date("${local.replace(" ", "T")}:00Z").getTime() - h * 3600000); const s = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d); if (s === "${local}") return d.getTime(); } return null; })()`);

const MOMENTS = [
  // Tuesday 11:00, open
  { at: "2026-12-22 11:00", kind: "soon", line: fr ? "Sur WhatsApp, on vous répond en moins de 2 h." : "On WhatsApp, we reply within 2 hours." },
  // Tuesday 14:00, the midday break
  { at: "2026-12-22 14:00", kind: "back", line: fr ? "L’atelier est fermé pour l’instant : on vous répond dès 16h." : "The atelier is closed right now: we reply from 16:00." },
  // Thursday 21:00: Friday is closed, back on Saturday
  { at: "2026-12-24 21:00", kind: "back", line: fr ? "L’atelier est fermé pour l’instant : on vous répond dès samedi 10h30." : "The atelier is closed right now: we reply from Saturday 10:30." },
];

try {
  await b.go(`${base}/${lang}/catalogue`, { wait: 2000 });
  const slug = await b.ev(`document.querySelector('.cgrid a[href*="/produit/"]')?.getAttribute('href')?.split('/produit/')[1]`);
  check(!!slug, `${tag}: a product to open (${slug})`);

  for (const m of MOMENTS) {
    const t = await instant(m.at);
    const id = await b.init(`(() => { const off = ${t} - Date.now(); const now = Date.now.bind(Date); Date.now = () => now() + off; })()`);
    await b.go(`${base}/${lang}/produit/${slug}`, { wait: 2500 });
    const r = await b.ev(`(() => { const p = document.querySelector('#buy-reply'); const wa = document.querySelector('.buy-links a[href^="https://wa.me/"]'); const r = p?.getBoundingClientRect(); return { text: p?.textContent, kind: p?.dataset.reply, described: wa?.getAttribute('aria-describedby'), h: r?.height }; })()`);
    check(r.text === m.line && r.kind === m.kind, `${tag} ${m.at}: « ${r.text} »`);
    check(r.described === "buy-reply", `${tag} ${m.at}: the WhatsApp link is described by the promise`);
    check(r.h > 0, `${tag} ${m.at}: the line holds its height (${r.h} px)`);
    if (shots && m === MOMENTS[0] || shots && m === MOMENTS[2]) {
      await b.ev(`document.querySelector('#buy-reply').scrollIntoView({ block: 'center', behavior: 'instant' }); true`);
      await sleep(400);
      await b.shot(`${shots}/reply-${m.kind}-${W}-${lang}.png`);
    }
    await b.uninit(id);
  }

  // the server sends an empty line of the same height: nothing moves when it fills in
  const html = await b.ev(`fetch(location.href).then((r) => r.text())`);
  check(/id="buy-reply"[^>]*><\/p>/.test(html), `${tag}: the server sends the line empty (filled from the visitor's clock)`);
  const cls = await b.ev(`new Promise((ok) => { let s = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) s += e.value; }).observe({ type: "layout-shift", buffered: true }); setTimeout(() => ok(s), 500); })`);
  check(cls < 0.1, `${tag}: layout shift stays under 0.1 (${cls.toFixed(3)})`);

  // no footage yet: the clips slot is not on the page at all, and no video is asked for
  check(await b.ev(`!document.querySelector('[data-clips]') && !document.querySelector('.pdp-clip video')`), `${tag}: no clip filmed yet, so no clips slot`);
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: no sideways scroll`);
  check(b.errors.length === 0, `${tag}: no script errors${b.errors.length ? ` (${b.errors[0]})` : ""}`);
} catch (e) {
  check(false, `${tag}: ${e.message}`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
