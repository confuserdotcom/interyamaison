// What visitors asked for (December 2026): the wheel scrolls as the computer does and nothing follows
// the pointer; a button back to the top of a long page; manual dark mode; three links in the
// menu; the filters open, count and sort; a made-to-measure piece has its drawing in the cart; the visit
// button opens WhatsApp; and without 3D the studio shows the wall drawn to scale and says how to turn 3D on.
//   node scripts/e2e/comforts.mjs http://localhost:3112 1440 900 fr
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "1440", H = "900", lang = "fr"] = process.argv.slice(2);
const w = +W, h = +H, phone = w <= 600, tag = `${w}px ${lang}`;
const { check, done } = checker();
const shot = process.env.SHOTS_DIR && ((b, name) => b.shot?.(`${process.env.SHOTS_DIR}/${name}-${w}.png`));
const scheme = (b, value) => b.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });

const b = await open(w, h);
await b.go(`${base}/${lang}`);
const top = `document.querySelector('.back-top')`;
check(await b.ev(`!!${top} && getComputedStyle(${top}).visibility === "hidden"`), `${tag}: no button at the top of the page`);
if (!phone) {
  await b.ev(`window.__s = []; addEventListener("scroll", () => __s.push([performance.now(), scrollY])); true`);
  await b.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: w / 2, y: h / 2 });
  await b.wheel(300);
  await sleep(1500);
  const s = await b.ev(`({ ms: __s.length ? __s.at(-1)[0] - __s[0][0] : 0, y: scrollY })`);
  check(Math.abs(s.y - 300) < 2 && s.ms < 500, `${tag}: one turn of the wheel moves the page by itself, with no glide after it (${Math.round(s.y)} px in ${Math.round(s.ms)} ms)`);
  check(await b.ev(`!document.querySelector(".mcursor, .ripple-canvas") && !document.documentElement.classList.contains("motion-desktop")`), `${tag}: nothing follows the pointer`);
}
await b.ev(`scrollTo({ top: innerHeight * 4, behavior: "instant" }); true`);
check(await b.wait(`${top}.hasAttribute("data-on") && getComputedStyle(${top}).opacity === "1"`, 5000), `${tag}: after two screens the button is there`);
const hit = await b.ev(`(() => { const r = ${top}.getBoundingClientRect(); return { size: Math.min(r.width, r.height), own: ${top}.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; })()`);
check(hit.size >= 44 && hit.own, `${tag}: it can be pressed, nothing covers it (${hit.size} px)`);
await shot?.(b, "top");
await b.click(".back-top");
check(await b.wait(`scrollY === 0`, 6000), `${tag}: it goes back to the top`);

const nav = await b.ev(`[...document.querySelectorAll(".site-nav a")].map((a) => a.getAttribute("href"))`);
check(nav.join() === ["catalogue", "creer", "atelier"].map((p) => `/${lang}/${p}`).join(), `${tag}: three links in the menu (${nav.join(", ")})`);

// The appearance button is independent of device settings.
await scheme(b, "light");
await sleep(300);
const ground = `getComputedStyle(document.body).backgroundColor`;
const light = await b.ev(ground);
await scheme(b, "dark");
await sleep(300);
check(await b.ev(ground) === light, `${tag}: device changes leave the page alone`);
await b.click(".appearance");
await b.wait(`${ground} === "rgb(28, 20, 16)"`);
const dark = await b.ev(ground);
await b.click(".appearance");
check(light === "rgb(238, 235, 230)" && dark === "rgb(28, 20, 16)", `${tag}: one tap switches to dark (${light}, ${dark})`);
await scheme(b, "light");

// the filters: open, one that empties the list is not offered, sorted by price
await b.go(`${base}/${lang}/catalogue`);
if (phone) {
  await b.click(".fsheet-open");
  check(await b.wait('document.querySelector(".fsheet")?.open', 15000), tag + ": filter sheet opens");
} else await b.click(".cat-group:nth-of-type(3) .cat-pick");
await sleep(500);
const tone = `.cat-choices a[href*="tone=noir"]`;
const n = +(await b.ev(`document.querySelector('${tone}').dataset.n`));
check(n > 0 && await b.ev(`document.querySelector('${tone}').getBoundingClientRect().height >= 44 && [...document.querySelectorAll(".cat-choices a[data-n]")].every((a) => +a.dataset.n > 0)`), `${tag}: the colours are there, each with how many pieces it keeps`);
await b.click(tone);
check(await b.wait(`document.querySelectorAll(".cgrid > *").length === ${n}`, 5000), `${tag}: black keeps the ${n} pieces it said`);
if (phone) { await b.click(".fsheet-foot .btn"); await sleep(300); } else {
  await b.key("Escape");
  check(await b.wait(`!document.querySelector(".cat-group[data-open]")`, 2000), `${tag}: Escape closes the choices`);
}
await b.go(`${base}/${lang}/catalogue?sort=low`);
const prices = await b.ev(`[...document.querySelectorAll(".cgrid .pcard-meta")].map((e) => +(e.textContent.split("·").pop().match(/\\d[\\d\\s,.\\u202f\\u00a0]*/)?.[0] ?? "").replace(/\\D/g, "")).filter(Boolean)`);
check(prices.length > 5 && prices.every((p, i) => !i || p >= prices[i - 1]), `${tag}: sorted by price (${prices.slice(0, 6).join(", ")}…)`);

// pieces made in the studio have no photograph: each line of the order draws its own
const line = (id, type, query) => ({ id, kind: "custom", config: { type, query }, title: type, detail: "", qty: 1, unit: 900, estimate: true, madeToOrder: true, fragile: false });
const lines = [line("1", "mirror", "s=arch&w=80&h=160&f=brass&l=back"), line("2", "neon", "type=neon&text=salam&color=pink&w=90&icon=heart"), line("3", "wood", "type=wood&style=slats&wood=oak&w=120&h=240"), line("4", "wallpaper", "type=wallpaper&pattern=arches&color=terracotta&area=10"), line("5", "art", "type=art&art=peony&w=60&h=80&frame=brass")];
await b.ev(`sessionStorage.setItem("interya-last-order", ${JSON.stringify(JSON.stringify({ ref: "INT-TESTTEST22", lines, totals: { total: 4500, deposit: 1350, delivery: 0, estimate: true }, payment: "cod", name: "Test", stored: true }))}); true`);
await b.go(`${base}/${lang}/commande/INT-TESTTEST22`);
check(await b.wait(`document.querySelectorAll(".lines svg[data-drawn]").length === 5`, 8000), `${tag}: the order draws its five pieces`);
const drawn = await b.ev(`[...document.querySelectorAll(".lines svg[data-drawn]")].map((s) => { const g = s.lastElementChild.getBBox(), r = s.getBoundingClientRect(); return { kind: s.dataset.drawn, w: Math.round(r.width), h: Math.round(r.height), ink: g.width > 5 && g.height > 5 }; })`);
check(drawn.every((d) => d.w > 40 && d.h > 50 && d.ink), `${tag}: each with something in it (${drawn.map((d) => `${d.kind} ${d.w}×${d.h}`).join(", ")})`);
const more = await b.ev(`(() => { const e = document.querySelector(".done-more"), c = getComputedStyle(e); return { h: e.getBoundingClientRect().height, border: c.borderTopWidth }; })()`);
check(more.h >= 44 && more.border !== "0px", `${tag}: "add another piece" is a button`);
await b.ev(`document.querySelector(".lines").scrollIntoView({ behavior: "instant" }); true`);
await shot?.(b, "order");

await b.go(`${base}/${lang}/showroom`);
const visit = await b.ev(`[...document.querySelectorAll(".visit .actions a")].map((a) => a.href)`);
check(visit[0]?.startsWith("https://wa.me/") && /maps/.test(visit[1] ?? "") && await b.ev(`!!document.querySelector('.visit-or a[href^="tel:"]') && !!document.querySelector('.visit-or a[href^="mailto:"]')`), `${tag}: the visit opens WhatsApp, then the map, with the phone and the e-mail beside`);
check(b.errors.filter((e) => !/_vercel/.test(e)).length === 0, `${tag}: no script errors ${b.errors[0] ?? ""}`);
b.close();

// 3D works: what turns the view is on screen, and the flat drawing is nowhere, not even hidden inside the canvas
const live = await open(w, h);
await live.go(`${base}/${lang}/configurateur`, { wait: 1000 });
await live.still();
const v = await live.ev(`({ drawn: window.__studioDrawn?.last > 0, flat: !!document.querySelector("[data-flat]"), inside: document.querySelectorAll("canvas a, canvas button, canvas summary").length, tools: [...document.querySelectorAll(".studio-hint, .studio-quick")].some((e) => e.offsetParent) })`);
check(v.drawn && !v.flat && !v.inside && v.tools, `${tag} 3D: the view keeps its own controls and no flat drawing (${JSON.stringify(v)})`);
live.close();

// no 3D on this computer: the wall drawn to scale, with every piece, and the way to turn 3D on
const flat = await open(w, h, { noWebgl: true });
await flat.go(`${base}/${lang}/configurateur?type=wood&style=slats&wood=oak&w=160&h=240&more=${encodeURIComponent("type=neon&text=salam&color=pink&w=90&x=0&y=140")}`, { wait: 1000 });
check(await flat.wait(`!!document.querySelector("[data-flat] svg")`, 15000), `${tag} no 3D: the drawing shows`);
const f = await flat.ev(`({ words: document.querySelector("[data-flat] text")?.textContent, hint: [...document.querySelectorAll(".studio-hint, .studio-quick")].some((e) => e.offsetParent), help: !!document.querySelector(".studio-flat-help summary"), wide: document.documentElement.scrollWidth > innerWidth })`);
check(f.words === "salam" && f.help && !f.hint && !f.wide, `${tag} no 3D: both pieces are drawn, the way to turn 3D on is there, and nothing tells to drag (${JSON.stringify(f)})`);
await flat.click(".studio-flat-help summary");
check(await flat.ev(`document.querySelector(".studio-flat-help").open`), `${tag} no 3D: the explanation opens`);
await shot?.(flat, "flat");
flat.close();
process.exit(done() ? 1 : 0);
