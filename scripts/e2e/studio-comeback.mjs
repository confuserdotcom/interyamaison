// The studio keeps the visitor's design when they leave it and come back (CON-125).
// usage: node scripts/e2e/studio-comeback.mjs http://localhost:3112 [width] [height]
// Needs a running build; does not need WebGL, so it runs in CI.
//
// - a design made in the studio is still there after browsing the shop and coming back to the
//   studio with nothing in its address (from the menu), with a quiet note that says so
// - the note closes, and "Repartir de zéro" opens the studio from scratch and forgets the design
// - a link that names a design (a product's "Voir en 3D", a shared link, a room page) always wins
//   over the kept design, with no note
// - switching language keeps the design too (the original CON-125)
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const tag = `${W}px`;
const { check, done } = checker();
const b = await open(+W, +H);
const q = (s) => b.ev(s);
const param = (k) => q(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
const kept = () => q(`localStorage.getItem("interya.design.last")`);
const note = "!!document.querySelector('[data-resumed]')";

try {
  // a fresh browser: the bare studio is the default mirror, with no note
  await b.go(`${root}/fr/configurateur`);
  await sleep(600);
  check(!(await q(note)), `${tag} a first visit opens the studio plainly, with no note`);

  // a neon is made from a link, then the address is the studio's own
  await b.go(`${root}/fr/configurateur?v=2&type=neon&text=Interya&r=bath`);
  check(await b.wait("new URLSearchParams(location.search).get('type') === 'neon'", 8000), `${tag} the studio opens the neon`);
  check(await b.wait(`(localStorage.getItem("interya.design.last") ?? "").includes("type=neon")`, 8000), `${tag} the design is kept in this browser`);

  // browsing the shop, then the studio from the menu (an address with nothing in it)
  // the shop's real address (it was /fr/boutique, a page not found, until CON-346)
  await b.go(`${root}/fr/catalogue`);
  await sleep(400);
  await b.go(`${root}/fr/configurateur`);
  check(await b.wait("new URLSearchParams(location.search).get('type') === 'neon'", 8000), `${tag} coming back to the studio finds the neon again (${await q("location.search")})`);
  check((await param("r")) === "bath", `${tag} in the same room`);
  check(await b.wait(note, 4000), `${tag} with a note saying the last design is back`);
  check(/Votre dernière création est revenue/.test(await q("document.querySelector('[data-resumed]')?.textContent ?? ''")), `${tag} in French`);
  const small = await q(`[...document.querySelectorAll('[data-resumed] button')].filter((e) => e.getBoundingClientRect().height < 44).length`);
  check(small === 0, `${tag} its buttons are big enough to tap`);

  // the note closes
  await b.click("[data-resumed] .studio-resumed-close");
  check(await b.wait(`!(${note})`, 3000), `${tag} the note closes`);

  // a link that names a design wins over the kept one, with no note
  await b.go(`${root}/fr/configurateur?type=wood&style=slats&wood=oak`);
  check(await b.wait("new URLSearchParams(location.search).get('type') === 'wood'", 8000), `${tag} a link to a design opens that design, not the kept one`);
  await sleep(500);
  check(!(await q(note)), `${tag} with no note`);

  // the same from a page of the site, by its own link and without a reload: the piece that was tapped, not
  // the default mirror (the studio used to correct a choice switched off in the settings before the address had changed)
  await b.go(`${root}/fr/produit/miroir-rond-led`);
  await b.wait("!!document.querySelector('main a[href*=\"configurateur?\"]')", 8000);
  await sleep(1200);
  const asked = await q(`(()=>{window.__same=1;const a=document.querySelector('main a[href*="configurateur?"]');a.click();return a.getAttribute('href')})()`);
  await b.wait("location.pathname.endsWith('/configurateur')", 8000);
  await sleep(1500);
  const wanted = new URLSearchParams(asked.split("?")[1]);
  const got = Object.fromEntries(await Promise.all(["s", "w", "r", "l"].map(async (k) => [k, await param(k)])));
  check((await q("window.__same")) === 1 && Object.entries(got).every(([k, v]) => v === wanted.get(k)), `${tag} a product's 3D link opens that product (${asked.slice(18, 60)}: ${JSON.stringify(got)})`);

  // a TV wall with five lights: its long list of lights must not widen the panel past the screen
  await b.go(`${root}/fr/configurateur?type=wood&style=slats&wood=walnut&w=240&h=250&made=tv.salon.slats.veneer.walnut.standard.groove.niches_drawers.top_niches_under_edge_tv.1.55&r=living&led=1`);
  check(await b.wait("!!document.querySelector('.studio-panel .opts .fold')", 15000), `${tag} a TV wall opens with its choices`);
  await sleep(600);
  const over = await q(`(()=>{const p=document.querySelector('.studio-panel').getBoundingClientRect();return [...document.querySelectorAll('.studio-panel .opts *')].filter((e)=>{const r=e.getBoundingClientRect();return r.width&&r.right>p.right+1&&!e.closest('.fold-v')}).map((e)=>e.className||e.tagName).slice(0,4)})()`);
  check(over.length === 0, `${tag} none of its choices is cut by the edge of the screen ${over.join(", ")}`);

  // the language switch keeps the design (the original CON-125)
  await b.go(`${root}/fr/configurateur?v=2&type=neon&text=Bonjour`);
  await b.wait("new URLSearchParams(location.search).get('text') === 'Bonjour'", 8000);
  await sleep(300);
  await b.go(`${root}/en/configurateur${await q("location.search")}`);
  check((await param("text")) === "Bonjour", `${tag} switching to English keeps the design`);

  // from scratch: back to the bare studio, the kept design forgotten
  await b.go(`${root}/fr/configurateur`);
  // checked, not only awaited: without the note there is nothing to click, and the three checks
  // below would fail for a reason they do not name (CON-346)
  check(await b.wait(note, 15000), `${tag} the kept design is back before starting from scratch`);
  await b.click("[data-start-fresh]");
  check(await b.wait("location.pathname.endsWith('/configurateur') && new URLSearchParams(location.search).get('type') !== 'neon'", 10000), `${tag} "Repartir de zéro" opens the studio from scratch`);
  await sleep(600);
  check(!(await q(note)), `${tag} with no note`);
  check(!(await kept())?.includes("text=Bonjour"), `${tag} and the old design is forgotten`);
  check(b.errors.length === 0, `${tag} no errors in the console${b.errors.length ? `: ${b.errors.slice(0, 2).join(" | ")}` : ""}`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
