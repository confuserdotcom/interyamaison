// Admin shell (CON-40, CON-86, CON-94, CON-181): the nine places (six daily ones, then the Gestion section that folds), a place's
// pages as tabs, the rail, the phone's bar and drawer, the account menu (SAV, Journal, Réglages, theme, sign-out), one main
// landmark with its skip link, global search and the Cmd+K palette.
//   node scripts/db/dev-root.mjs && node scripts/e2e/admin-nav.mjs http://localhost:3113 1440 900
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const { check, done } = checker();
const tag = `${w}px`;
const b = await open(w, h);
check(!(await loginAs(b, base)).startsWith("/admin/login"), `${tag}: dev root signs in`);

// a client to look for
const client = await b.ev(`(async () => {
  const r = await fetch('/admin/clients'); const html = await r.text();
  const m = html.match(/href="\\/admin\\/clients\\/([0-9a-f-]{36})"/); return m ? m[1] : null; })()`);

const SIDE = 'nav[data-nav="side"]', BAR = 'nav[data-nav="bar"]';
await b.go(`${base}/admin/orders`);
// one main landmark, and the skip link points at it (CON-115)
check(await b.ev(`(() => { const m = document.querySelectorAll('main, [role=main]'); const s = document.querySelector('[data-testid=skip-to-content]'); return m.length === 1 && !!s && document.getElementById(s.getAttribute('href').slice(1)) === m[0]; })()`), `${tag}: one main landmark, the skip link points at it`);
const DAILY = ["/admin", "/admin/requests", "/admin/quotes", "/admin/orders", "/admin/production", "/admin/clients"];
if (!phone) {
  const first = await b.ev(`[...document.querySelectorAll('${SIDE} [data-nav-key]')].map((e) => e.querySelector('a')?.getAttribute('href') ?? e.getAttribute('href'))`);
  check(JSON.stringify(first.slice(0, 6)) === JSON.stringify(DAILY), `${tag}: sidebar starts with Aujourd'hui, Boîte, Devis, Commandes, Atelier, Clients (${first})`);
  const all = await b.ev(`[...document.querySelectorAll('${SIDE} a')].map((a) => a.getAttribute('href'))`);
  for (const h of ["/admin/stock", "/admin/produits", "/admin/invoices"]) check(all.includes(h), `${tag}: ${h} is a place in Gestion`);
  for (const h of ["/admin/deliveries", "/admin/sav", "/admin/journal", "/admin/settings"]) check(!all.includes(h), `${tag}: ${h} is not a sidebar entry any more`);
  check((await b.ev(`document.querySelectorAll('${SIDE} [data-nav-key]').length`)) === 9, `${tag}: nine places`);
  check(await b.ev(`document.querySelector('${SIDE} [aria-current="page"]')?.getAttribute('href')`) === "/admin/orders", `${tag}: Commandes is current`);
  check(await b.ev(`!document.querySelector('${BAR}')?.offsetParent`), `${tag}: no phone bar on desk`);
  check(await b.ev(`!!document.querySelector('[data-search-open]')?.offsetParent`), `${tag}: search field in the top bar`);
} else {
  const slots = await b.ev(`[...document.querySelectorAll('${BAR} li > *')].map((a) => a.textContent.trim())`);
  check(slots.length === 5 && slots[4] === "Plus", `${tag}: phone bar has five slots ending with Plus (${slots})`);
  check(await b.ev(`[...document.querySelectorAll('${BAR} li > *')].every((a) => a.getBoundingClientRect().height >= 44)`), `${tag}: bar targets are 44px or more`);
  check(await b.ev(`document.querySelector('${BAR} [aria-current="page"]')?.getAttribute('href')`) === "/admin/orders", `${tag}: Commandes is current on the bar`);
  await b.click("[data-nav-more]");
  check(await b.wait(`[...document.querySelectorAll('dialog[open] a')].some((a) => a.getAttribute('href') === '/admin/stock')`, 4000), `${tag}: Plus opens every place in a drawer`);
  check((await b.ev(`document.querySelectorAll('dialog[open] [data-nav-key]').length`)) === 9, `${tag}: the drawer lists the nine places`);
  await b.key("Escape");
  check(await b.wait(`!document.querySelector('dialog[open]')`, 3000), `${tag}: Esc closes the drawer`);
  // a rail folded on the desk must not reach the phone: the drawer keeps labels and folding sections
  await b.ev(`document.cookie = 'adm-ui=' + encodeURIComponent(JSON.stringify({ rail: true, closed: ['gestion'], views: {} })) + '; Path=/admin'`);
  await b.go(`${base}/admin/orders`);
  await b.click("[data-nav-more]");
  check(await b.wait(`!!document.querySelector('dialog[open] [data-section-toggle="gestion"]')`, 4000), `${tag}: the drawer folds sections too`);
  check(await b.ev(`!document.querySelector('dialog[open] a[href="/admin/stock"]') && !!document.querySelector('dialog[open] a[href="/admin/quotes"]')`), `${tag}: the drawer keeps the desk's folded sections`);
  check(await b.ev(`document.querySelector('dialog[open] nav').getBoundingClientRect().width > 200`), `${tag}: the drawer shows labels even when the desk rail is folded`);
  check(await b.ev(`[...document.querySelectorAll('dialog[open] [data-section-toggle]')].every((t) => t.getBoundingClientRect().height >= 44)`), `${tag}: fold toggles are 44px or more on the phone`);
  await b.key("Escape");
  await b.ev(`document.cookie = 'adm-ui=; Path=/admin; Max-Age=0'`);
  await b.go(`${base}/admin/menu`);
  check(await b.ev(`document.querySelectorAll('[data-menu-link]').length >= 12`), `${tag}: the menu page still lists every place`);
  check(await b.ev(`['/admin/sav', '/admin/journal', '/admin/settings'].every((h) => !!document.querySelector('[data-menu-link="' + h + '"]'))`), `${tag}: the menu page lists SAV, Journal and Réglages`);
}
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: no sideways scroll`);
check(await b.ev(`!!document.querySelector('[data-notif-link]')?.offsetParent`), `${tag}: notifications in the top bar`);

// theme: force dark, survive a reload, back to following the system. Desk: the account menu; phone: the menu page
const bg = () => b.ev(`getComputedStyle(document.body).backgroundColor`);
const pickTheme = async (label) => {
  if (phone) {
    await b.go(`${base}/admin/menu`);
    await b.click(`[data-theme-switch="menu"] [data-theme-choice="${label === "Sombre" ? "dark" : "system"}"]`);
  } else {
    await b.click("[data-user-menu]");
    await b.wait(`[...document.querySelectorAll('[role^=menuitem]')].some((m) => m.textContent.includes(${JSON.stringify(label)}))`, 3000);
    await b.ev(`[...document.querySelectorAll('[role^=menuitem]')].find((m) => m.textContent.includes(${JSON.stringify(label)})).click()`);
    await b.key("Escape");
  }
};
const before = await bg();
await pickTheme("Sombre");
check(await b.wait(`document.documentElement.dataset.theme === 'dark'`, 2000), `${tag}: Sombre forces the dark theme`);
check((await bg()) !== before || (await b.ev(`matchMedia('(prefers-color-scheme: dark)').matches`)), `${tag}: the page turns dark`);
await b.go(`${base}/admin/orders`);
check(await b.ev(`document.documentElement.dataset.theme === 'dark'`), `${tag}: dark is kept after a reload`);
await pickTheme("Auto");
check(await b.wait(`!('theme' in document.documentElement.dataset)`, 2000), `${tag}: Auto follows the system again`);
await b.go(`${base}/admin/orders`);
check(await b.ev(`!document.documentElement.hasAttribute('data-theme')`), `${tag}: Auto is kept after a reload`);
if (!phone) {
  await b.click("[data-user-menu]");
  check(await b.wait(`[...document.querySelectorAll('[role^=menuitem]')].some((m) => m.textContent.includes('Se déconnecter'))`, 3000), `${tag}: sign-out lives in the account menu`);
  check(await b.ev(`['/admin/sav', '/admin/journal', '/admin/settings'].every((h) => !!document.querySelector('[data-account-link="' + h + '"]'))`), `${tag}: SAV, Journal and Réglages live in the account menu`);
  await b.click('[data-account-link="/admin/settings"]');
  check(await b.wait(`location.pathname === '/admin/settings'`, 8000), `${tag}: Réglages opens from the account menu`);
  await sleep(800);
  check(await b.ev(`!document.querySelector('${SIDE} [aria-current="page"]')`), `${tag}: on Réglages no sidebar place is current`);
}
check(await b.ev(`!document.querySelector('[role=main] form button')?.textContent.includes('Se déconnecter')`), `${tag}: no sign-out in the page body`);

// folding (CON-86): a section folds and stays folded after a reload, the section holding the
// current page never folds, and "[" folds the rail, kept too. All of it lives in the adm-ui cookie.
if (!phone) {
  const has = (href) => b.ev(`[...document.querySelectorAll('${SIDE} a')].some((a) => a.getAttribute('href') === '${href}')`);
  const T = '[data-section-toggle="gestion"]';
  await b.go(`${base}/admin/orders`);
  check(await b.ev(`document.querySelector('${T}')?.getAttribute('aria-expanded') === 'true'`), `${tag}: Gestion starts open`);
  await b.click(T);
  check(await b.wait(`!document.querySelector('${SIDE} a[href="/admin/stock"]')`, 2000), `${tag}: Gestion folds`);
  check(await b.ev(`document.cookie.includes('adm-ui=')`), `${tag}: the fold is written to the adm-ui cookie`);
  await b.go(`${base}/admin/orders`);
  check(!(await has("/admin/stock")) && (await b.ev(`document.querySelector('${T}')?.getAttribute('aria-expanded') === 'false'`)), `${tag}: Gestion is still folded after a reload`);
  await b.go(`${base}/admin/stock`);
  check((await has("/admin/stock")) && (await b.ev(`document.querySelector('${T}')?.getAttribute('aria-disabled') === 'true'`)), `${tag}: the section holding the current page stays open`);
  await b.go(`${base}/admin/orders`);
  await b.click(T);
  check(await b.wait(`!!document.querySelector('${SIDE} a[href="/admin/stock"]')`, 2000), `${tag}: Gestion opens again`);

  const width = () => b.ev(`Math.round(document.querySelector('${SIDE}').getBoundingClientRect().width)`);
  const wide = await width();
  await b.ev(`(() => { const i = document.createElement('input'); i.id = 'e2e-field'; document.querySelector('[role=main]').prepend(i); i.focus(); })()`);
  await b.key("[");
  await sleep(300);
  check((await width()) === wide, `${tag}: "[" typed in a field does not fold the rail`);
  await b.ev(`document.getElementById('e2e-field').remove()`);
  await b.key("[");
  await sleep(400);
  const rail = await width();
  check(rail < wide && rail <= 80, `${tag}: "[" folds the sidebar to a rail (${wide} to ${rail})`);
  await b.go(`${base}/admin/orders`);
  check((await width()) === rail, `${tag}: the rail is kept after a reload, no jump on first paint`);

  // the rail (CON-94): one icon per section, each opening a flyout of its entries
  const R = (k) => `[data-section-rail="${k}"]`;
  check((await b.ev(`[...document.querySelectorAll('${SIDE} a')].filter((a) => a.checkVisibility()).length`)) === 6, `${tag}: the rail shows the six daily places as links`);
  check((await b.ev(`document.querySelectorAll('${SIDE} [data-section-rail]').length`)) === 1, `${tag}: then one icon for the Gestion section`);
  await b.click(R("gestion"));
  check(await b.wait(`[...document.querySelectorAll('[role=dialog] a[href="/admin/invoices"]')].some((a) => a.checkVisibility())`, 2000), `${tag}: the Gestion icon opens a flyout of its places`);
  await b.click('[role=dialog] a[href="/admin/invoices"]');
  check(await b.wait(`location.pathname === '/admin/invoices'`, 8000), `${tag}: a flyout entry opens its page`);
  await sleep(1500);
  check(await b.ev(`document.querySelector('${R("gestion")}')?.hasAttribute('data-selected')`), `${tag}: the section holding the page shows as selected`);
  await b.ev(`document.querySelector('${R("gestion")}').focus()`);
  await b.key("Enter");
  check(await b.wait(`document.querySelector('${R("gestion")}').getAttribute('aria-expanded') === 'true' && !!document.activeElement.closest('[role=dialog]')`, 2000), `${tag}: Enter opens the flyout and moves focus into it`);
  await b.key("Escape");
  check(await b.wait(`document.querySelector('${R("gestion")}').getAttribute('aria-expanded') === 'false' && document.activeElement.matches('${R("gestion")}')`, 2000), `${tag}: Esc closes it and gives focus back`);
  await b.go(`${base}/admin/orders`);
  await b.key("[");
  await sleep(400);
  check((await width()) === wide, `${tag}: "[" opens it again`);
}

// a place's pages as tabs (ADR 0021): Atelier shows Production, Livraisons, Agenda; a tab opens its page and the
// place stays the current one; a place with one page shows no tabs
const TABS = '[data-place-tabs="atelier"]';
await b.go(`${base}/admin/production`);
check(await b.ev(`JSON.stringify([...document.querySelectorAll('${TABS} a')].map((a) => a.getAttribute('href'))) === JSON.stringify(["/admin/production", "/admin/deliveries", "/admin/calendar"])`), `${tag}: Atelier shows its three pages as tabs`);
check(await b.ev(`document.querySelector('${TABS} [aria-current="page"]')?.getAttribute('href') === '/admin/production'`), `${tag}: the open page is the current tab`);
check(await b.ev(`[...document.querySelectorAll('${TABS} a')].every((a) => a.getBoundingClientRect().height >= (${phone} ? 44 : 32))`), `${tag}: tabs are ${phone ? "44" : "32"}px or more`);
await b.click(`${TABS} a[href="/admin/deliveries"]`);
check(await b.wait(`location.pathname === '/admin/deliveries' && document.querySelector('${TABS} [aria-current="page"]')?.getAttribute('href') === '/admin/deliveries'`, 8000), `${tag}: a tab opens its page`);
if (!phone) check(await b.ev(`document.querySelector('${SIDE} [data-nav-key="atelier"] [aria-current="page"], ${SIDE} [data-nav-key="atelier"][aria-current="page"]') !== null || document.querySelector('${SIDE} [data-nav-key="atelier"]')?.hasAttribute('data-selected')`), `${tag}: Atelier stays the current place on Livraisons`);
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} tabs: no sideways scroll`);
await b.go(`${base}/admin/orders`);
check(await b.ev(`!document.querySelector('[data-place-tabs]')`), `${tag}: a place with one page shows no tabs`);

// lists: a table on desk, cards on the phone; j/k move between rows
for (const [path, attr] of [["/admin/orders", "orders"], ["/admin/quotes", "quotes"], ["/admin/clients", "clients"]]) {
  await b.go(`${base}${path}`);
  const table = await b.ev(`(() => { const t = document.querySelector('[data-${attr}-table]'); return !!t && !!t.offsetParent; })()`);
  const cards = await b.ev(`(() => { const c = document.querySelector('.dt-cards'); return !!c && !!c.offsetParent; })()`);
  // lists on the kit's ViewTable (orders, clients) keep one table at every size and drop their
  // phone-hidden columns; the older lists (quotes) still swap to cards on the phone (CON-138)
  const kit = await b.ev(`!!document.querySelector('[data-${attr}-table] [data-view-table]')`);
  if (kit) check(table && !cards, `${tag} ${attr}: one table${phone ? ", phone columns only" : ""}`);
  else check(phone ? !table && cards : table && !cards, `${tag} ${attr}: ${phone ? "cards" : "a table"} shown`);
  if (!phone && table) {
    check(await b.ev(`[...document.querySelectorAll('[data-${attr}-table] thead th')].every((th) => th.getAttribute('scope') === 'col')`), `${tag} ${attr}: headers are scoped`);
    await b.key("j"); await b.key("j");
    check(await b.ev(`document.activeElement === document.querySelectorAll('[data-${attr}-table] a.dt-main')[1]`), `${tag} ${attr}: j moves to the second row`);
    await b.key("k");
    check(await b.ev(`document.activeElement === document.querySelector('[data-${attr}-table] a.dt-main')`), `${tag} ${attr}: k moves back`);
  }
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} ${attr}: no sideways scroll`);
}

// the Inbox is one list of rows at every size (CON-41); j/k move between them too
await b.go(`${base}/admin/requests?tab=all`);
check(await b.wait("!!document.querySelector('[data-list] [data-inbox-row]')"), `${tag} inbox: rows listed`);
if (!phone) {
  await b.key("j"); await b.key("j");
  check(await b.ev(`document.activeElement === document.querySelectorAll('[data-list] a.dt-main')[1]`), `${tag} inbox: j moves to the second row`);
}
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} inbox: no sideways scroll`);

// search page
await b.go(`${base}/admin/search?q=C-2026`);
check(await b.ev(`!!document.querySelector('[data-search-group="order"] a[href^="/admin/orders/"]')`), `${tag}: search page finds orders by number`);
await b.go(`${base}/admin/search?q=x`);
check(await b.ev(`document.body.innerText.includes('au moins deux')`), `${tag}: search explains the two-character minimum`);
await b.go(`${base}/admin/search?q=zzzzqqqq`);
check(await b.ev(`document.body.innerText.includes('Aucun résultat')`), `${tag}: search says when nothing matches`);

// palette (Astryx CommandPalette): keyboard only. The highlighted row is the one the field
// points at (aria-activedescendant); each row's data-value is the page it opens.
const OPEN = `(() => { const d = document.querySelector('[data-palette]'); const g = d?.tagName === 'DIALOG' ? d : d?.closest('dialog') ?? d?.querySelector('dialog'); return !!g?.open; })()`;
const LIT = `document.getElementById(document.querySelector('[data-palette-input]')?.getAttribute('aria-activedescendant') ?? '')`;
await b.go(`${base}/admin/orders`);
await b.key("k", { meta: true });
const opened = await b.wait(OPEN, 6000);
check(opened, `${tag}: Cmd+K opens the palette`);
if (opened) {
  check(await b.wait(`document.activeElement?.matches('[data-palette-input]')`, 3000), `${tag}: focus is in the palette's field`);
  await b.type("C-2026");
  check(await b.wait(`!!document.querySelector('[role=option][data-value^="/admin/orders/"]')`, 6000), `${tag}: palette finds orders`);
  // Enter right after typing opens the first hit (nothing highlighted yet)
  const first = await b.ev(`document.querySelector('[role=option]')?.dataset.value`);
  await b.key("Enter");
  check(await b.wait(`location.pathname === ${JSON.stringify(first)}`, 8000), `${tag}: type then Enter opens the first hit`);
  check(await b.wait(`!${OPEN}`, 3000), `${tag}: palette closes after opening`);
  // arrows move the highlight, Enter opens the highlighted row
  await b.key("k", { meta: true });
  await b.wait(OPEN, 4000);
  await b.type("C-2026");
  await b.wait(`!!document.querySelector('[role=option][data-value^="/admin/orders/"]')`, 6000);
  await b.key("ArrowDown");
  await b.key("ArrowDown");
  check(await b.ev(`[...document.querySelectorAll('[role=option]')].indexOf(${LIT}) === 1`), `${tag}: arrows move the highlight`);
  const target = await b.ev(`${LIT}?.dataset.value`);
  await b.key("Enter");
  check(await b.wait(`location.pathname === ${JSON.stringify(target)}`, 8000), `${tag}: Enter opens the highlighted hit`);
  await b.key("k", { meta: true });
  await b.wait(OPEN, 4000);
  await b.type("zzzz-rien");
  check(await b.wait(`!!document.querySelector('[role=option][data-value^="/admin/search?q="]')`, 6000), `${tag}: a search with no hit still offers the full search page`);
  await b.key("Escape");
  check(await b.wait(`!${OPEN}`, 3000), `${tag}: Esc closes the palette`);
}
if (client) {
  await b.go(`${base}/admin/clients/${client}`);
  const ph = await b.ev(`(document.body.innerText.match(/0[5-7](?: ?\\d{2}){4}/) || [null])[0]`);
  if (ph) {
    await b.go(`${base}/admin/search?q=${encodeURIComponent(ph)}`);
    check(await b.ev(`!!document.querySelector('[data-search-group="client"] a[href="/admin/clients/${client}"]')`), `${tag}: search finds a client by the phone as written (${ph})`);
  }
}
if (phone) {
  // every control 44px on the phone; links inside a sentence are inline targets, a checkbox counts by its label
  for (const p of ["/admin", "/admin/dashboard", "/admin/deliveries", "/admin/stock/suppliers", "/admin/reviews", "/admin/settings/automations", "/admin/menu", "/admin/search?q=C-2026"]) {
    await b.go(`${base}${p}`);
    const small = await b.ev(`[...document.querySelectorAll('[role=main] :is(button, a, input:not([type=hidden]), select, textarea, summary)')]
      // a kit text field's tap target is its frame, which the <input> fills (astryx.css)
      .filter((e) => e.offsetParent && (e.closest('.astryx-text-input') ?? e).getBoundingClientRect().height < 44)
      // UI SDK's form-only radios: aria-hidden, no pointer, no focus; the visible segment is the target
      .filter((e) => e.getAttribute('aria-hidden') !== 'true')
      .filter((e) => !(e.type === 'checkbox' || e.type === 'radio') || (e.closest('label')?.getBoundingClientRect().height ?? 0) < 44)
      .filter((e) => !(e.tagName === 'A' && e.closest('p:not(.row), td')))
      .map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 24))`);
    check(small.length === 0, `${tag} ${p}: every control is 44px or more (${small.slice(0, 4).join(", ")})`);
  }
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
await sleep(100);
process.exit(done() ? 1 : 0);
