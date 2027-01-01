// Admin shell (CON-40, CON-86, CON-94): nine places named after the work (CON-181, ADR 0021), groups that fold, the rail, the phone's bar and drawer,
// the account menu (theme, sign-out), global search and the Cmd+K palette.
//   npm run e2e:admin-nav   (both sizes, against :3112; CI runs it in "studio-admin" and the nightly, CON-362)
//   node scripts/db/dev-root.mjs && node scripts/e2e/admin-nav.mjs http://localhost:3113 1440 900
import { checker, open, sleep } from "./browser.mjs";
import { loginAs, signedIn } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 768;
const { check, done } = checker();
const tag = `${w}px`;
const b = await open(w, h);
check(signedIn(await loginAs(b, base)), `${tag}: dev root signs in`);

// a client to look for
const client = await b.ev(`(async () => {
  const r = await fetch('/admin/clients'); const html = await r.text();
  const m = html.match(/href="\\/admin\\/clients\\/([0-9a-f-]{36})"/); return m ? m[1] : null; })()`);
// orders to look for, by the start of their number: it carries the year they were made in, so it is read from
// one of them ("C-2026" written here failed every pull request from the first minute of 2027)
const orderYear = await b.ev(`(async () => (await (await fetch('/admin/orders')).text()).match(/\\bC-\\d{4}(?=-)/)?.[0] ?? null)()`);
check(!!orderYear, `${tag}: there are orders to search for (${orderYear})`);

const SIDE = 'nav[data-nav="side"]', BAR = 'nav[data-nav="bar"]';
await b.go(`${base}/admin/orders`);
if (!phone) {
  const first = await b.ev(`[...document.querySelectorAll('${SIDE} :is(a, [data-section-toggle])')].map((a) => a.getAttribute('href') ?? a.dataset.sectionToggle)`);
  check(JSON.stringify(first) === JSON.stringify(["/admin", "/admin/requests", "/admin/quotes", "/admin/orders", "atelier", "/admin/clients", "stock", "catalogue", "finances"]), `${tag}: the sidebar is nine places, in the order of the work (${first})`);
  await b.click("[data-user-menu]");
  check(await b.wait(`['/admin/sav', '/admin/journal', '/admin/settings'].every((h) => document.querySelector('[data-account-link="' + h + '"]')?.checkVisibility())`, 3000), `${tag}: after-sales, Journal and Settings are in the account menu`);
  await b.click('[data-account-link="/admin/sav"]');
  check(await b.wait(`location.pathname === '/admin/sav'`, 8000), `${tag}: an account entry opens its page`);
  await b.go(`${base}/admin/deliveries`);
  check(await b.ev(`JSON.stringify([...document.querySelectorAll('[data-page] > nav .subnav a')].map((a) => a.getAttribute('href'))) === JSON.stringify(['/admin/production', '/admin/deliveries', '/admin/calendar'])`), `${tag}: Atelier's pages are tabs`);
  check(await b.ev(`document.querySelectorAll('main, [role=main]').length === 1`), `${tag}: one main landmark`);
  check(await b.ev(`(() => { const a = document.querySelector('[data-testid="skip-to-content"]'); const id = a?.getAttribute('href')?.slice(1); return !!id && !!document.getElementById(id)?.closest('main, [role=main]'); })()`), `${tag}: the skip link points at it`);
  await b.go(`${base}/admin/orders`);
  // measure the table itself, not the page's first child: a demo banner or a first-visit tip can come first (CON-362)
  const room = `(() => { const p = document.querySelector('[data-page]'); const s = getComputedStyle(p); return p.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 1; })()`;
  check(await b.wait(`(document.querySelector('[data-orders-table]')?.getBoundingClientRect().width ?? 0) >= ${room}`, 4000), `${tag}: the list uses the full width`);
  check(await b.ev(`[...document.querySelectorAll('[data-page] > :is([data-demo-banner], [data-first-hint])')].every((e) => e.getBoundingClientRect().width >= ${room})`), `${tag}: the demo banner and the tip span the page too`);
  check(await b.ev(`document.querySelector('${SIDE} [aria-current="page"]')?.getAttribute('href')`) === "/admin/orders", `${tag}: Commandes is current`);
  check(await b.ev(`!document.querySelector('${BAR}')?.offsetParent`), `${tag}: no phone bar on desk`);
  check(await b.ev(`!!document.querySelector('[data-search-open]')?.offsetParent`), `${tag}: search field in the top bar`);
} else {
  const slots = await b.ev(`[...document.querySelectorAll('${BAR} li > *')].map((a) => a.textContent.trim())`);
  check(slots.length === 5 && slots[4] === "Plus", `${tag}: phone bar has five slots ending with Plus (${slots})`);
  check(await b.ev(`[...document.querySelectorAll('${BAR} li > *')].every((a) => a.getBoundingClientRect().height >= 44)`), `${tag}: bar targets are 44px or more`);
  check(await b.ev(`document.querySelector('${BAR} [aria-current="page"]')?.getAttribute('href')`) === "/admin/orders", `${tag}: Commandes is current on the bar`);
  await b.click("[data-nav-more]");
  check(await b.wait(`!!document.querySelector('dialog[open] [data-section-toggle="stock"]')`, 4000), `${tag}: Plus opens every place in a drawer`);
  await b.key("Escape");
  check(await b.wait(`!document.querySelector('dialog[open]')`, 3000), `${tag}: Esc closes the drawer`);
  // a rail folded on the desk must not reach the phone: the drawer keeps labels and folding sections
  await b.ev(`document.cookie = 'adm-ui=' + encodeURIComponent(JSON.stringify({ rail: true, closed: ['stock'], open: ['catalogue'], views: {} })) + '; Path=/admin'`);
  await b.go(`${base}/admin/orders`);
  await b.click("[data-nav-more]");
  check(await b.wait(`!!document.querySelector('dialog[open] [data-section-toggle="stock"]')`, 4000), `${tag}: the drawer folds sections too`);
  check(await b.ev(`!document.querySelector('dialog[open] a[href="/admin/stock"]') && !!document.querySelector('dialog[open] a[href="/admin/produits"]')`), `${tag}: the drawer keeps what the desk folded and opened`);
  check(await b.ev(`document.querySelector('dialog[open] nav').getBoundingClientRect().width > 200`), `${tag}: the drawer shows labels even when the desk rail is folded`);
  check(await b.ev(`[...document.querySelectorAll('dialog[open] [data-section-toggle]')].every((t) => t.getBoundingClientRect().height >= 44)`), `${tag}: fold toggles are 44px or more on the phone`);
  await b.key("Escape");
  await b.ev(`document.cookie = 'adm-ui=; Path=/admin; Max-Age=0'`);
  await b.go(`${base}/admin/menu`);
  check(await b.ev(`document.querySelectorAll('[data-menu-link]').length >= 12`), `${tag}: the menu page still lists every place`);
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
  await b.key("Escape");
}
check(await b.ev(`!document.querySelector('[role=main] form button')?.textContent.includes('Se déconnecter')`), `${tag}: no sign-out in the page body`);

// folding (CON-86): a section folds and stays folded after a reload, the section holding the
// current page never folds, and "[" folds the rail, kept too. All of it lives in the adm-ui cookie.
if (!phone) {
  const has = (href) => b.ev(`[...document.querySelectorAll('${SIDE} a')].some((a) => a.getAttribute('href') === '${href}')`);
  const T = '[data-section-toggle="stock"]';
  await b.go(`${base}/admin/orders`);
  check(await b.ev(`document.querySelector('${T}')?.getAttribute('aria-expanded') === 'false'`), `${tag}: Stock starts folded`);
  await b.click(T);
  check(await b.wait(`!!document.querySelector('${SIDE} a[href="/admin/stock"]')`, 2000), `${tag}: Stock opens`);
  await b.go(`${base}/admin/orders`);
  check(await has("/admin/stock"), `${tag}: Stock is still open after a reload`);
  await b.click(T);
  check(await b.wait(`!document.querySelector('${SIDE} a[href="/admin/stock"]')`, 2000), `${tag}: Stock folds`);
  check(await b.ev(`document.cookie.includes('adm-ui=')`), `${tag}: the fold is written to the adm-ui cookie`);
  await b.go(`${base}/admin/orders`);
  check(!(await has("/admin/stock")) && (await b.ev(`document.querySelector('${T}')?.getAttribute('aria-expanded') === 'false'`)), `${tag}: Stock is still folded after a reload`);
  await b.go(`${base}/admin/stock`);
  check((await has("/admin/stock")) && (await b.ev(`document.querySelector('${T}')?.getAttribute('aria-disabled') === 'true'`)), `${tag}: the section holding the current page stays open`);
  await b.go(`${base}/admin/orders`);
  await b.click(T);
  check(await b.wait(`!!document.querySelector('${SIDE} a[href="/admin/stock"]')`, 2000), `${tag}: Stock opens again`);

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
  check((await b.ev(`[...document.querySelectorAll('${SIDE} a')].filter((a) => a.checkVisibility()).length`)) === 5, `${tag}: the rail shows the five single pages as links`);
  check((await b.ev(`document.querySelectorAll('${SIDE} [data-section-rail]').length`)) === 4, `${tag}: and one icon per group (Atelier, Stock, Catalogue, Finances)`);
  await b.click(R("stock"));
  check(await b.wait(`[...document.querySelectorAll('[role=dialog] a[href="/admin/stock/suppliers"]')].some((a) => a.checkVisibility())`, 2000), `${tag}: the Stock icon opens a flyout of its entries`);
  await b.click('[role=dialog] a[href="/admin/stock/suppliers"]');
  check(await b.wait(`location.pathname === '/admin/stock/suppliers'`, 8000), `${tag}: a flyout entry opens its page`);
  await sleep(1500);
  check(await b.ev(`document.querySelector('${R("stock")}')?.hasAttribute('data-selected') && !document.querySelector('${R("finances")}')?.hasAttribute('data-selected')`), `${tag}: the section holding the page shows as selected`);
  await b.ev(`document.querySelector('${R("atelier")}').focus()`);
  await b.key("Enter");
  check(await b.wait(`document.querySelector('${R("atelier")}').getAttribute('aria-expanded') === 'true' && !!document.activeElement.closest('[role=dialog]')`, 2000), `${tag}: Enter opens the flyout and moves focus into it`);
  await b.key("Escape");
  check(await b.wait(`document.querySelector('${R("atelier")}').getAttribute('aria-expanded') === 'false' && document.activeElement.matches('${R("atelier")}')`, 2000), `${tag}: Esc closes it and gives focus back`);
  await b.go(`${base}/admin/orders`);
  await b.key("[");
  await sleep(400);
  check((await width()) === wide, `${tag}: "[" opens it again`);
}

// lists: one table at every size; j/k move between rows
for (const [path, attr] of [["/admin/orders", "orders"], ["/admin/quotes", "quotes"], ["/admin/clients", "clients"]]) {
  await b.go(`${base}${path}`);
  const table = await b.ev(`(() => { const t = document.querySelector('[data-${attr}-table]'); return !!t && !!t.offsetParent; })()`);
  // the kit's ViewTable keeps one table at every size and drops its phone-hidden columns (CON-138, CON-174)
  check(table, `${tag} ${attr}: one table${phone ? ", phone columns only" : ""}`);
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
await b.go(`${base}/admin/search?q=${orderYear}`);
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
  await b.type(orderYear);
  check(await b.wait(`!!document.querySelector('[role=option][data-value^="/admin/orders/"]')`, 6000), `${tag}: palette finds orders`);
  // Enter right after typing opens the first hit (nothing highlighted yet)
  const first = await b.ev(`document.querySelector('[role=option]')?.dataset.value`);
  await b.key("Enter");
  check(await b.wait(`location.pathname === ${JSON.stringify(first)}`, 8000), `${tag}: type then Enter opens the first hit`);
  check(await b.wait(`!${OPEN}`, 3000), `${tag}: palette closes after opening`);
  // arrows move the highlight, Enter opens the highlighted row
  await b.key("k", { meta: true });
  await b.wait(OPEN, 4000);
  await b.type(orderYear);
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
  for (const p of ["/admin", "/admin/dashboard", "/admin/deliveries", "/admin/stock/suppliers", "/admin/reviews", "/admin/settings/automations", "/admin/menu", `/admin/search?q=${orderYear}`]) {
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
