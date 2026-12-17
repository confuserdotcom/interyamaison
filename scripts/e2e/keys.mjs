// The admin's keyboard (CON-93): "?" opens the sheet, "g c" goes to Clients, j / k move between
// rows, "/" focuses the list's own search, and no key fires inside a field.
// Usage: node scripts/e2e/keys.mjs http://localhost:3112 1440 900   (then 390 844: the hint hides)
// Leave 30 s between two runs: the two-step code of one 30 s window is refused a second time.
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const W = Number(w);
const tag = `${W}px`;
const { check, done } = checker();
const b = await open(W, Number(h));
// the sheet's content can sit in the page while closed, so "open" means seen
const sheet = "!!document.querySelector('[data-keys-sheet]')?.checkVisibility()";

try {
  await loginAs(b, base);
  await b.go(`${base}/admin/orders`);
  await b.wait("!!document.querySelector('[data-orders-table]')", 20000);
  await sleep(400);

  if (W >= 1024) {
    // the sheet
    await b.key("?", { shift: true });
    check(await b.wait(sheet, 4000).then(() => true, () => false), `${tag} "?" opens the shortcut sheet`);
    const text = await b.ev("document.querySelector('[data-keys-sheet]')?.innerText ?? ''");
    check(/Ligne suivante/.test(text) && /Clients/.test(text) && /Replier la barre/.test(text), `${tag} the sheet lists list keys, places and the sidebar`);
    await b.key("Escape");
    check(await b.wait(`!(${sheet})`, 4000).then(() => true, () => false), `${tag} Escape closes the sheet`);

    // j / k
    await b.key("j");
    const first = await b.ev("document.activeElement?.matches('table.dt tbody a.dt-main, [data-list] a.dt-main') ? document.activeElement.textContent : null");
    await b.key("j");
    const second = await b.ev("document.activeElement?.textContent");
    await b.key("k");
    const back = await b.ev("document.activeElement?.textContent");
    check(!!first && first !== second && back === first, `${tag} j and k move between rows`);
    await b.key("Escape");
    check(await b.ev("!document.activeElement?.matches('a.dt-main')"), `${tag} Escape lets go of the row`);

    // "/" goes to the list's own search; nothing fires in it
    await b.key("/");
    check(await b.ev("document.activeElement?.type === 'search'"), `${tag} "/" focuses the list's search`);
    await b.key("g");
    await b.key("c");
    await b.key("?", { shift: true });
    await sleep(500);
    const at = await b.url();
    const opened = await b.ev(sheet);
    check(at.startsWith("/admin/orders") && !opened, `${tag} no key fires while typing in the search (${at}${opened ? ", sheet open" : ""})`);
    await b.key("Escape");
    await b.ev("document.activeElement?.blur()");

    // the hint in the ListToolbar opens the sheet
    await b.go(`${base}/admin/clients`);
    await b.wait("!!document.querySelector('[data-keys-hint]')", 20000);
    check(await b.ev("!!document.querySelector('[data-keys-hint]').offsetParent"), `${tag} the ListToolbar shows the keyboard hint on a desk`);
    await b.click("[data-keys-hint]");
    check(await b.wait(sheet, 4000).then(() => true, () => false), `${tag} the hint opens the sheet`);
    await b.key("Escape");
    await b.wait(`!(${sheet})`, 4000).catch(() => {});

    // g then a letter
    await b.go(`${base}/admin/orders`);
    await b.wait("!!document.querySelector('[data-orders-table]')", 20000);
    await sleep(300);
    await b.key("g");
    await b.key("c");
    check(await b.wait("location.pathname === '/admin/clients'", 8000).then(() => true, () => false), `${tag} g c goes to Clients`);
    await sleep(300);
    await b.key("g");
    await b.key("o");
    check(await b.wait("location.pathname === '/admin/orders'", 8000).then(() => true, () => false), `${tag} g o goes to Orders`);
  } else {
    await b.go(`${base}/admin/clients`);
    await b.wait("!!document.querySelector('[data-keys-hint]')", 20000);
    check(await b.ev("!document.querySelector('[data-keys-hint]').offsetParent"), `${tag} the keyboard hint hides on a phone`);
  }
  check(b.errors.length === 0, `${tag} no console errors${b.errors.length ? `: ${b.errors.slice(0, 2).join(" | ")}` : ""}`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);
