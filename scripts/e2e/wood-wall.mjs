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
const TAB = { work: "work", room: "work", panel: "style", material: "material", wood: "material", core: "material", storage: "storage", opening: "storage", mirror: "size", light: "size" };
const tab = async (t) => { await b.click(`#cp-tab-${t}`); await b.wait(`${q(`#cp-tab-${t}`)}.getAttribute("aria-selected") === "true"`); await sleep(500); };
// a finer choice waits in a folded line, a finish in its family: open what holds it, as a visitor does
const unfold = async (group, value) => {
  const input = q(`.cp-pick input[name="cp-${group}"][value="${value}"]`);
  if (await b.ev(`${input}?.closest("details")?.open === false`)) await b.click(`.cp-fold[data-fold="${group}"] summary`);
  if (await b.ev(`!!${input}?.closest(".cp-family")?.hidden`)) await b.click(`.cp-families button:nth-child(${await b.ev(`[...document.querySelectorAll(".cp-family")].findIndex((f) => f.contains(${input})) + 1`)})`);
};
const pick = async (group, value) => { await tab(TAB[group]); await unfold(group, value); await b.click(`.cp-pick input[name="cp-${group}"][value="${value}"]`); };
const opened = `document.querySelectorAll('.ws-front[data-open="true"]').length`, fronts = `document.querySelectorAll(".ws-front").length`;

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

// a step wider than the phone makes it zoom out, and every press lands beside its choice
const wide = [];
for (const t of ["work", "style", "material", "storage", "size", "price"]) { await tab(t); const w = await b.ev("Math.max(innerWidth, document.documentElement.scrollWidth)"); if (w > +W) wide.push(`${t} ${w}`); }
check(!wide.length, `${tag}: no step is wider than the screen (${wide.join(", ") || W})`);

await pick("wood", "oak"); await pick("mirror", "arch"); await pick("panel", "frames");
const m = await b.ev(message);
check(lang === "fr" ? /Entrée ; entrée, couloir ; 200 × 240 cm ; moulures ; placage bois naturel ; chêne naturel ; .*miroir arche ; console suspendue ; .*LED : /.test(m) : /Entrance; hallway; 200 × 240 cm; mouldings; natural wood veneer; natural oak; .*arch mirror; floating console; .*LED: /.test(m), `${tag}: the message says the wall on screen (${m})`);
check(await b.ev(`${q(".ws")}.dataset.wood === "oak" && !!${q(".ws-mirror")} && ${q(".cp-picture")}.getAttribute("aria-label").length > 40`), `${tag}: the drawing follows, and says so to a screen reader`);
await shot("chene");
const px = `Math.round(${q(".ws-panel")}.getBoundingClientRect().width / ${q(".ws-mirror")}?.getBoundingClientRect().width * 100)`;
const before = await b.ev(px);
await tab("size");
await b.ev(`${q(".cp-width input")}.focus({ preventScroll: true }); true`);
for (let i = 0; i < 12; i++) await b.key("ArrowRight");
// the wall widens over 0.45 s, longer on a slow runner: wait for its new width, not for a fixed time
const wider = await b.wait(`${q(".cp-width b")}.textContent === "260 cm" && ${px} > ${before} * 1.2`);
check(wider, `${tag}: a wider wall is drawn wider around the same mirror (${await b.ev(`${q(".cp-width b")}.textContent`)}, ${before} to ${await b.ev(px)})`);
await pick("work", "tv"); await pick("wood", "walnut"); await pick("panel", "slats");
check(await b.ev(`!!${q(".ws-tv")} && !${q(".ws-mirror")} && !${q('input[name="cp-mirror"]')}`), `${tag}: a TV wall has a screen and no mirror to pick`);
await sleep(700); await shot("tv");

// what opens: by a tap, by a key, all at once; the piece keeps its place
const leaf = `new DOMMatrix(getComputedStyle(${q(".ws-front > .ws-leaf")}).transform).isIdentity`;
check((await b.ev(opened)) === 0 && (await b.ev(leaf)), `${tag}: everything starts closed`);
await b.ev(`${q(".cp-stage")}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
await b.click(".ws-front");
check(await b.wait(`${opened} === 1 && !(${leaf})`), `${tag}: a tap on a drawer opens it`);
await b.ev(`${q(".ws-front")}.focus({ preventScroll: true }); true`); await b.key("Enter");
check(await b.wait(`${opened} === 0`), `${tag}: a key closes it`);
await b.click(".cp-openall");
check(await b.wait(`${opened} === ${fronts} && ${fronts} > 1`), `${tag}: one button opens everything`);

// every piece is drawn, inside the picture, with something in it
const drawn = [];
for (const work of ["entree", "mur", "tv", "lit", "niche", "biblio", "bureau", "commode", "dressing", "vasque", "cuisine"]) {
  await b.ev(`${q(`input[name="cp-work"]`)} || ${q("#cp-tab-work")}.click(); true`);
  await b.wait(`!!${q(`input[name="cp-work"][value="${work}"]`)}`);
  await b.ev(`${q(`input[name="cp-work"][value="${work}"]`)}.click(); true`);
  await b.wait(`${q(".ws")}.dataset.work === "${work}"`); await sleep(520);
  const bad = await b.ev(`(() => { const s = ${q(".cp-picture")}.getBoundingClientRect(), all = [...document.querySelectorAll(".ws-piece :is(.ws-panel, .ws-body, .ws-front, .ws-bay, .ws-board, .ws-mirror)")].map((e) => e.getBoundingClientRect()); return !all.length ? "nothing" : all.filter((r) => r.width < 2 || r.left < s.left || r.right > s.right || r.top < s.top - 1 || r.bottom > s.bottom).length; })()`);
  if (bad) drawn.push(`${work}: ${bad}`);
}
check(!drawn.length, `${tag}: the 11 pieces are drawn whole, inside the picture ${drawn.join(", ")}`);

// what cannot be made: greyed, with its reason; what no longer fits moves, and says so
await pick("work", "vasque"); await tab("material");
check(await b.ev(`${q('input[name="cp-material"][value="solid"]')}.disabled && ${q('input[name="cp-core"][value="hydro"]')}.checked && /humidi/i.test(${q(".cp-picks")}.textContent)`), `${tag}: no solid wood in a bathroom, and the page says why`);
await pick("work", "lit"); await pick("panel", "textile");
check(await b.wait(`/Tissu|Fabric/.test(${q(".cp-said")}.textContent)`), `${tag}: an upholstered headboard moves to fabric, and says so (${await b.ev(`${q(".cp-said")}.textContent`)})`);
await tab("material");
check(await b.ev(`[...document.querySelectorAll('input[name="cp-wood"]')].map((i) => i.value).join() === "linen,boucle,velvet,leather,cane"`), `${tag}: it is offered in fabrics only`);
await pick("work", "mur"); await pick("panel", "slats"); await pick("wood", "oak");
check(await b.ev(`/type=wood.*style=slats.*wood=oak/.test(document.querySelector('.cp-3d')?.href ?? "")`), `${tag}: a slatted oak wall opens in the 3D studio as composed`);
await pick("work", "dressing");
check(await b.ev(`/made=dressing\\./.test(document.querySelector('.cp-3d')?.href ?? "")`), `${tag}: a wardrobe opens in 3D too, with its doors (CON-457)`);
// the next step brings the sheet back in sight
await b.ev(`${q(".cp-next")}.scrollIntoView({ block: "center", behavior: "instant" }); true`);
await b.click(".cp-next"); await sleep(900);
check(await b.ev(`(() => { const r = ${q(".cp-tabs")}.getBoundingClientRect(), at = document.elementFromPoint(r.left + 40, r.top + 24); return r.top >= 0 && r.bottom < innerHeight && !!at?.closest(".cp-tabs"); })()`), `${tag}: the next step shows from its top`);
await b.ev(`${q('.cp-tabs [aria-selected="true"]')}.focus({ preventScroll: true }); true`); await b.key("ArrowLeft");
check(await b.wait(`document.activeElement?.id === "cp-tab-work" && document.activeElement.getAttribute("aria-selected") === "true"`), `${tag}: the arrow keys move between the steps`);
// one question at a time: what a step shows fits under the drawing, and every choice is one of its own taps away
const steps = [];
for (const t of ["work", "style", "material", "storage", "size"]) {
  await tab(t);
  const r = await b.ev(`(() => { const p = ${q(".cp-picks")}, seen = [...p.querySelectorAll(".cp-group, .cp-check, .cp-fold")].filter((e) => e.offsetParent && !e.parentElement.closest(".cp-fold")); return { rows: seen.length, h: Math.round(p.getBoundingClientRect().height), form: !!${q(".cp-form")}?.offsetParent }; })()`);
  if (r.rows > 4 || r.form || r.h > (+W < 700 ? 380 : 420)) steps.push(`${t}: ${JSON.stringify(r)}`);
}
check(!steps.length, `${tag}: each step asks little, and the form waits for the end ${steps.join(", ")}`);
await tab("style"); await b.click(".cp-later");
check(await b.wait(`!!${q(".cp-form")}.offsetParent && document.querySelectorAll(".cp-recap li").length === 5`).catch(() => false), `${tag}: the price is one tap from any step, with the choices read back`);
await sleep(500); await shot("prix");
await b.fill('.cp-form input[name="name"]', "Test");
await b.click(".cp-recap li:nth-child(2) button");
check(await b.wait(`${q("#cp-tab-style")}.getAttribute("aria-selected") === "true"`), `${tag}: a line read back leads to its choice`);
await b.click("#cp-tab-price");
check(await b.wait(`${q('.cp-form input[name="name"]')}.value === "Test"`), `${tag}: what was typed is still there`);
check(await b.ev(`!${q(".cp-form")}.checkValidity()`), `${tag}: no request leaves without a name and a phone`);

// a mirror from the page itself
await b.click(".shelf-card:first-child input");
await b.click(".shelf-card:first-child .shelf-buy .btn");
check(await b.wait(`JSON.parse(localStorage.getItem("interya-cart-v1") ?? "[]").length === 1 && !!${q(".shelf-next .dress")}`), `${tag}: a mirror is added from the home page, and the entrance around it is offered`);
const shape = await b.ev(`${q(".shelf-next .dress")}.dataset.dress`);
await b.ev(`${q(".shelf-next")}.scrollIntoView({ block: "center", behavior: "instant" }); true`); await sleep(500); await shot("offre");
await b.click(".shelf-next .dress a");
check(await b.wait(`${q(".ws")}.dataset.work === "entree" && !!${q(`.ws-mirror[data-shape="${shape}"]`)}`), `${tag}: it opens the entrance with that mirror (${shape})`);
check(/J’ai déjà choisi|I have already chosen/.test(await b.ev(message)), `${tag}: the message names the mirror in the order`);

// from the order page
await b.go(`${base}/${lang}/panier`, { wait: 1800 });
check(await b.wait(`!!${q(".cart-lines .dress")}`), `${tag}: the order page offers it too`);
await shot("panier");
await b.go(`${base}/${lang}?miroir=capsule#entree`, { wait: 2200 });
check(await b.wait(`!!${q('.ws-mirror[data-shape="capsule"]')}`), `${tag}: a link opens the wall with its mirror`);
await b.go(`${base}/${lang}/catalogue/bois`, { wait: 1800 });
check(await b.ev(`!!${q(".cp")} && document.querySelectorAll("h1").length === 1`), `${tag}: the wall is on the woodwork page`);

// neon: the word written goes to the studio
await b.go(`${base}/${lang}`, { wait: 1500 });
// a mirror picked in the composer is on the wood when the 3D opens, not left behind
await pick("work", "entree"); await pick("mirror", "halfmoon");
await b.click(".cp-3d");
check(await b.wait(`location.pathname.endsWith("/configurateur") && document.querySelectorAll(".onwall-list li").length === 2`, 20000), `${tag}: the 3D opens on the wall and its mirror`);
check(/demi-lune|half-moon/i.test(await b.ev(`document.querySelector(".onwall-list")?.innerText ?? ""`)), `${tag}: the mirror is the one picked`);
check(/Sur devis|On quote/.test(await b.ev(`document.querySelector(".studio-amount")?.innerText ?? ""`)), `${tag}: composed woodwork is on quote, no price is made up`);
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
