// The wood wall composed on the page, mirrors bought from the home page, and the entrance offered with a mirror:
//   node scripts/e2e/wood-wall.mjs http://localhost:3112 1440 900 fr
// Sends no request: the form is filled and its message read from the WhatsApp link. SHOTS_DIR=<folder> keeps pictures.
import { join } from "node:path";
import { checker, open, sleep } from "./browser.mjs";

const [base, W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const { check, done } = checker();
const tag = `${W}px ${lang}`;
const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
const lit = `${q(".wall-switch")}.getAttribute('aria-checked') === 'true'`;
const glow = `Number(getComputedStyle(${q(".ws-cove")}).opacity)`;
const LIT = `${lit} && ${glow} === 1`, UNLIT = `!(${lit}) && ${glow} === 0`;
const message = `decodeURIComponent(${q(".cp-note a")}.href.split("text=")[1])`;

const b = await open(+W, +H);
const shot = async (n) => process.env.SHOTS_DIR && b.shot(join(process.env.SHOTS_DIR, `${W}-${n}.png`));
const pick = (group, value) => b.click(`.cp-pick input[name="cp-${group}"][value="${value}"]`);

await b.go(`${base}/${lang}`, { wait: 2600 });
const fit = await b.ev(`(() => { const r = [...document.querySelectorAll('.hero-h .enter-line > span')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().right; }); return r.length === 2 && Math.max(...r) <= innerWidth && document.documentElement.scrollWidth <= innerWidth; })()`);
check((await b.ev("innerWidth")) === +W, `${tag}: nothing widens the page (${await b.ev("innerWidth")} px)`);
check(fit, `${tag}: the headline fits the screen in two lines`);
check(await b.wait(UNLIT), `${tag}: the wall waits, unlit`);
// where it stands: the first screen is pinned, and scrolling it into view would slide the page over it
const at = await b.ev(`(() => { const r = ${q(".hero-link")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
for (const type of ["mousePressed", "mouseReleased"]) await b.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
check(await b.wait(LIT, 8000), `${tag}: the first button leads to the wall, which lights up on arrival`);
await shot("entree");
await b.click(".wall-switch");
check(await b.wait(UNLIT), `${tag}: the switch turns it off`);
await shot("jour");
await b.ev(`${q(".wall-switch")}.focus({ preventScroll: true }); true`);
await b.key(" ");
check(await b.wait(LIT), `${tag}: the keyboard turns it on`);

await pick("wood", "oak"); await pick("mirror", "arch"); await pick("panel", "frames");
const m = await b.ev(message);
check(lang === "fr" ? /Entrée, 200 cm de large, moulures, chêne, miroir arche, console suspendue\.$/.test(m) : /Entrance, 200 cm wide, mouldings, oak, arch mirror, floating console\.$/.test(m), `${tag}: the message says the wall on screen (${m})`);
check(await b.ev(`${q(".ws")}.dataset.wood === "oak" && !!${q(".ws-mirror")} && ${q(".cp-picture")}.getAttribute("aria-label").length > 40`), `${tag}: the drawing follows, and says so to a screen reader`);
await shot("chene");
const px = `Math.round(${q(".ws-panel")}.getBoundingClientRect().width / ${q(".ws-mirror")}?.getBoundingClientRect().width * 100)`;
const before = await b.ev(px);
await b.ev(`${q(".cp-width input")}.focus(); true`);
for (let i = 0; i < 6; i++) await b.key("ArrowRight");
// the wall widens over 0.45 s, longer on a slow runner: wait for its new width, not for a fixed time
const wider = await b.wait(`${q(".cp-width b")}.textContent === "260 cm" && ${px} > ${before} * 1.2`);
check(wider, `${tag}: a wider wall is drawn wider around the same mirror (${await b.ev(`${q(".cp-width b")}.textContent`)}, ${before} to ${await b.ev(px)})`);
await pick("work", "tv"); await pick("wood", "walnut"); await pick("panel", "slats");
check(await b.ev(`!!${q(".ws-tv")} && !${q(".ws-mirror")} && !${q('input[name="cp-mirror"]')}`), `${tag}: a TV wall has a screen and no mirror to pick`);
await sleep(700); await shot("tv");
check(await b.ev(`!${q(".cp-form")}.checkValidity()`), `${tag}: no request leaves without a name and a phone`);

// a mirror from the page itself
await b.click(".shelf-card:first-child input");
await b.click(".shelf-card:first-child .shelf-buy .btn");
check(await b.wait(`JSON.parse(localStorage.getItem("interya-cart-v1") ?? "[]").length === 1 && !!${q(".shelf-next .dress")}`), `${tag}: a mirror is added from the home page, and the entrance around it is offered`);
const shape = await b.ev(`${q(".shelf-next .dress")}.dataset.dress`);
await b.ev(`${q(".shelf-next")}.scrollIntoView({ block: "center", behavior: "instant" }); true`); await sleep(500); await shot("offre");
await b.click(".shelf-next .dress a");
check(await b.wait(`${q('input[name="cp-work"][value="entree"]')}.checked && ${q(`input[name="cp-mirror"][value="${shape}"]`)}?.checked`), `${tag}: it opens the entrance with that mirror (${shape})`);
check(/J’ai déjà choisi|I have already chosen/.test(await b.ev(message)), `${tag}: the message names the mirror in the order`);

// from the order page
await b.go(`${base}/${lang}/panier`, { wait: 1800 });
check(await b.wait(`!!${q(".cart-lines .dress")}`), `${tag}: the order page offers it too`);
await shot("panier");
await b.go(`${base}/${lang}?miroir=capsule#entree`, { wait: 2200 });
check(await b.wait(`${q('input[name="cp-mirror"][value="capsule"]')}.checked`), `${tag}: a link opens the wall with its mirror`);
await b.go(`${base}/${lang}/catalogue/bois`, { wait: 1800 });
check(await b.ev(`!!${q(".cp")} && document.querySelectorAll("h1").length === 1`), `${tag}: the wall is on the woodwork page`);

// neon: the word written goes to the studio
await b.go(`${base}/${lang}`, { wait: 1500 });
const cut = `(() => { const e = ${q(".neon-word input")}; e.scrollIntoView({ block: "center", behavior: "instant" }); return e.scrollWidth - e.clientWidth; })()`;
await b.ev(`document.fonts.ready.then(() => true)`); await sleep(500);
check((await b.ev(cut)) <= 0, `${tag}: the neon word is whole`);
await shot("neon");
check(await b.ev(`(() => { const u = new URLSearchParams(new FormData(${q(".neon-band form")})); return u.get("type") === "neon" && u.get("text") === "Marhba"; })()`), `${tag}: the neon form carries the word to the studio`);
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();

const html = await (await fetch(`${base}/${lang}`)).text();
check(/class="cp-stage" data-lit="true"/.test(html), `${lang}: without scripts the wall is there, lit`);
process.exit(done() ? 1 : 0);
