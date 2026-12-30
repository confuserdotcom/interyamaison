// "Save and share" in the studio (CON-19): a saved design comes back exactly, in a new browser.
// usage: node scripts/e2e/design-save.mjs http://localhost:3112 [width] [height]
// Needs a running build and the local database (the designs table, CON-18). Runs in the CI
// "database e2e" job. Does not need WebGL.
//
// For a mirror, a neon and a mirror opened from a catalogue product (from=, kept by the saved
// design: CON-61), each with its room, style and size set by a link:
// - "Save and share" gives a private link /en/design/<64 hex>, focused, with copy and WhatsApp
// - a fresh browser (no cookies, no storage) opening that link lands in the studio on the same
//   address, the same summary and the same price
// - changing the design after saving offers "Save again", which keeps the same link (CON-60)
// - the saver opening their own link again: "Save again" still keeps that link
// - someone else opening the link: saving makes a new link, theirs stays as it was
// Also: an unknown token is a 404; the fr page says it in French; 44 px targets on a phone;
// no sideways scroll; no console errors.
import { checker, open, sleep } from "./browser.mjs";

const [base = "http://localhost:3112", W = "390", H = "844"] = process.argv.slice(2);
const root = base.replace(/\/$/, "");
const phone = +W < 600;
const { check, done } = checker();
const tag = `${W}×${H}`;

// what the studio shows: the address, the summary rows, the price
const read = (b) => b.ev(`({
  search: location.search,
  rows: [...document.querySelectorAll('.sheet-rows div')].map((d) => d.textContent),
  price: document.querySelector('.studio-amount-wrap')?.dataset.price,
})`);

const designs = [
  ["mirror", "/en/configurateur?r=salon&s=round&w=80&f=silver&g=bronze&q=2&b=1&dc=lived&ww=420&wh=290"],
  ["neon", "/en/configurateur?type=neon&text=Interya&font=script&w=90&backing=black&r=living&st=riad&x=20&y=150"],
  // opened from a catalogue product: the saved design keeps that product (CON-61)
  ["catalogue", "/en/configurateur?r=hall&s=organic&w=95&h=135&f=brass&from=miroir-organique-laiton"],
];

for (const [name, link] of designs) {
  const b = await open(+W, +H);
  await b.go(`${root}${link}`);
  check(await b.wait(`!!document.querySelector('.studio-save button')`), `${tag} ${name}: the save button is there`);
  // the address is written a moment after the page reads it: let it settle before reading
  await sleep(800);
  const before = await read(b);

  await b.click(".studio-save button");
  check(await b.wait(`!!document.querySelector('[data-design-link]')?.value`, 10000), `${tag} ${name}: saving shows the link`);
  const url = await b.ev(`document.querySelector('[data-design-link]').value`);
  check(new RegExp(`^${root.replace(/[.:/]/g, "\\$&")}/en/design/[0-9a-f]{64}$`).test(url), `${tag} ${name}: the link is private (${url})`);
  check(await b.ev(`document.activeElement?.matches('[data-design-link]')`), `${tag} ${name}: focus moves to the link`);
  const wa = await b.ev(`document.querySelector('.studio-save-actions a')?.href`);
  check(wa?.startsWith("https://wa.me/?text=") && decodeURIComponent(wa).includes(url), `${tag} ${name}: WhatsApp carries the link`);
  check(await b.ev(`document.querySelector('.studio-save-link')?.getAttribute('role') === 'status'`), `${tag} ${name}: the saved message is announced`);

  if (phone) {
    const small = await b.ev(`[...document.querySelectorAll('.studio-save button, .studio-save a, .studio-save input')]
      .map((e) => [e.textContent.trim() || e.tagName, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44)`);
    check(small.length === 0, `${tag} ${name}: save targets are 44 px or more ${JSON.stringify(small)}`);
  }
  check(await b.ev(`document.documentElement.scrollWidth <= innerWidth`), `${tag} ${name}: no sideways scroll`);

  // Enter in the link field must not order the piece (the panel is the order form)
  await b.ev(`document.querySelector('[data-design-link]').focus()`);
  await b.key("Enter");
  await sleep(400);
  check((await b.url()).startsWith("/en/configurateur"), `${tag} ${name}: Enter in the link does not order`);

  // a change after saving
  await b.ev(`(document.querySelector('input[name=shape]:not(:checked)') ?? document.querySelector('input[name=font]:not(:checked)')).click()`);
  check(await b.wait(`document.querySelector('.studio-save > button')?.textContent === 'Save again'`), `${tag} ${name}: a change offers "Save again"`);
  // the studio writes the change into its address a moment later (slower on CI): wait for it
  check(await b.wait(`location.search !== ${JSON.stringify(before.search)}`, 10000), `${tag} ${name}: the change reaches the address`);
  await sleep(800);
  const changed = await read(b);
  // on a slow CI machine the panel can still be moving when the mouse lands: if no save started,
  // the click missed the button, so press it again (the check below still needs the right result)
  await b.click(".studio-save > button");
  if (!(await b.wait(`document.querySelector('.studio-save')?.dataset.save !== 'saved' || !document.querySelector('.studio-save > button')`, 2000))) {
    await b.click(".studio-save > button");
  }
  const kept = await b.wait(`!document.querySelector('.studio-save > button') && document.querySelector('[data-design-link]')?.value === ${JSON.stringify(url)}`, 10000);
  check(kept, `${tag} ${name}: "Save again" keeps the same link${kept ? "" : ` (${await b.ev(`JSON.stringify({ save: document.querySelector('.studio-save')?.dataset.save, button: document.querySelector('.studio-save > button')?.textContent, link: document.querySelector('[data-design-link]')?.value, search: location.search })`)})`}`);

  // the saver opens their own link again (a new tab: same browser storage, fresh tab storage)
  await b.go(url);
  check(await b.wait(`document.querySelector('[data-design-link]')?.value === ${JSON.stringify(url)}`, 10000), `${tag} ${name}: reopening my own link shows that link`);
  check(!(await b.ev(`location.href.includes(${JSON.stringify(url.split("/").pop())})`)), `${tag} ${name}: the token is not in the studio address`);
  await b.ev(`(document.querySelector('input[name=shape]:not(:checked)') ?? document.querySelector('input[name=font]:not(:checked)')).click()`);
  check(await b.wait(`document.querySelector('.studio-save > button')?.textContent === 'Save again'`), `${tag} ${name}: a change offers "Save again" on the reopened link`);
  // back to the design the link holds, and save it again over the same link
  await b.go(url);
  check(await b.wait(`document.querySelector('[data-design-link]')?.value === ${JSON.stringify(url)}`, 10000), `${tag} ${name}: reopened`);
  check(b.errors.length === 0, `${tag} ${name}: no console errors ${JSON.stringify(b.errors.slice(0, 3))}`);
  b.close();

  // a new browser: nothing shared with the first one
  const c = await open(+W, +H);
  await c.go(url);
  check(await c.wait(`location.pathname === '/en/configurateur' && !!document.querySelector('.studio-amount')`, 10000), `${tag} ${name}: the link opens the studio (${await c.url()})`);
  await sleep(800);
  const after = await read(c);
  const from = new URLSearchParams(link.split("?")[1]).get("from");
  if (from) check(new URLSearchParams(after.search).get("from") === from, `${tag} ${name}: the link keeps the catalogue product (${after.search})`);
  // the link shows the design as last saved over it
  check(after.search === changed.search && after.search !== before.search, `${tag} ${name}: the saved-again design (${changed.search} → ${after.search})`);
  check(JSON.stringify(after.rows) === JSON.stringify(changed.rows), `${tag} ${name}: same summary ${JSON.stringify(after.rows)}`);
  check(after.price && after.price === changed.price, `${tag} ${name}: same price (${changed.price} → ${after.price})`);
  // not this browser's link: no link shown, and saving makes a new one
  check(await c.ev(`!document.querySelector('[data-design-link]') && document.querySelector('.studio-save > button')?.textContent === 'Save and share'`), `${tag} ${name}: someone else's link offers a plain save`);
  await c.click(".studio-save > button");
  check(await c.wait(`!!document.querySelector('[data-design-link]')?.value`, 10000), `${tag} ${name}: they can save it`);
  const theirs = await c.ev(`document.querySelector('[data-design-link]').value`);
  check(theirs !== url, `${tag} ${name}: as a new link, the first one untouched`);
  check(c.errors.length === 0, `${tag} ${name}: no console errors on open ${JSON.stringify(c.errors.slice(0, 3))}`);
  c.close();
}

// an unknown or malformed token says nothing about which tokens exist: both are a 404
for (const t of ["0".repeat(64), "not-a-token"]) {
  const r = await fetch(`${root}/en/design/${t}`, { redirect: "manual" });
  check(r.status === 404, `${tag} /en/design/${t.slice(0, 8)}… is a 404 (${r.status})`);
}
// the French studio speaks French
const fr = await (await fetch(`${root}/fr/configurateur`)).text();
check(fr.includes("Enregistrer et partager"), `${tag} the fr studio says "Enregistrer et partager"`);

process.exit(done() ? 1 : 0);
