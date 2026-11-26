// Admin v2 A0: navigation by job, the phone's menu, global search and the Cmd+K palette.
//   node scripts/db/dev-root.mjs && node scripts/e2e/admin-nav.mjs http://localhost:3113 1440 900
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), phone = w < 900;
const { check, done } = checker();
const tag = `${w}px`;
const b = await open(w, h);
check(!(await loginAs(b, base)).startsWith("/admin/login"), `${tag}: dev root signs in`);

// a client to look for
const client = await b.ev(`(async () => {
  const r = await fetch('/admin/clients'); const html = await r.text();
  const m = html.match(/href="\\/admin\\/clients\\/([0-9a-f-]{36})"/); return m ? m[1] : null; })()`);

await b.go(`${base}/admin/orders`);
if (!phone) {
  const groups = await b.ev(`[...document.querySelectorAll('.nav-side .nav-group-label')].map((e) => e.textContent)`);
  check(JSON.stringify(groups) === JSON.stringify(["Ventes", "Atelier", "Stock", "Catalogue"]), `${tag}: sidebar groups by job (${groups})`);
  check(await b.ev(`document.querySelector('.nav-side a[aria-current="page"]')?.getAttribute('href')`) === "/admin/orders", `${tag}: Commandes is current`);
  check(await b.ev(`!document.querySelector('nav[aria-label="Ventes"]') && document.querySelectorAll('.subnav').length <= 1`), `${tag}: no section tab row on orders, one filter row at most`);
  check(await b.ev(`getComputedStyle(document.querySelector('.nav-bar')).display === 'none'`), `${tag}: no phone bar on desk`);
} else {
  const slots = await b.ev(`[...document.querySelectorAll('.nav-bar a')].map((a) => a.textContent.trim())`);
  check(slots.length === 5 && slots[4] === "Plus", `${tag}: phone bar has five slots ending with Plus (${slots})`);
  check(await b.ev(`[...document.querySelectorAll('.nav-bar a')].every((a) => a.getBoundingClientRect().height >= 44)`), `${tag}: bar targets are 44px or more`);
  await b.click('.nav-bar a[href="/admin/menu"]');
  await b.wait("location.pathname === '/admin/menu'");
  check(await b.ev(`document.querySelectorAll('[data-menu-link]').length >= 12`), `${tag}: menu lists every place`);
  check(await b.ev(`[...document.querySelectorAll('.menu-list .row-link')].every((a) => a.getBoundingClientRect().height >= 56)`), `${tag}: menu rows are 56px`);
  check(await b.ev(`document.querySelector('.nav-bar a[aria-current="page"]')?.getAttribute('href')`) === "/admin/menu", `${tag}: Plus is current on the menu`);
}
check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag}: no sideways scroll`);

// lists: a table on desk, cards on the phone; j/k move between rows
for (const [path, attr] of [["/admin/orders", "orders"], ["/admin/quotes", "quotes"], ["/admin/requests", "requests"], ["/admin/clients", "clients"]]) {
  await b.go(`${base}${path}`);
  const table = await b.ev(`(() => { const t = document.querySelector('[data-${attr}-table]'); return !!t && !!t.offsetParent; })()`);
  const cards = await b.ev(`(() => { const c = document.querySelector('.dt-cards'); return !!c && !!c.offsetParent; })()`);
  check(phone ? !table && cards : table && !cards, `${tag} ${attr}: ${phone ? "cards" : "a table"} shown`);
  if (!phone && table) {
    check(await b.ev(`[...document.querySelectorAll('[data-${attr}-table] th')].every((th) => th.getAttribute('scope') === 'col')`), `${tag} ${attr}: headers are scoped`);
    await b.key("j"); await b.key("j");
    check(await b.ev(`document.activeElement === document.querySelectorAll('[data-${attr}-table] a.dt-main')[1]`), `${tag} ${attr}: j moves to the second row`);
    await b.key("k");
    check(await b.ev(`document.activeElement === document.querySelector('[data-${attr}-table] a.dt-main')`), `${tag} ${attr}: k moves back`);
  }
  check(await b.ev("document.documentElement.scrollWidth <= innerWidth"), `${tag} ${attr}: no sideways scroll`);
}

// search page
await b.go(`${base}/admin/search?q=C-2026`);
check(await b.ev(`!!document.querySelector('[data-search-group="order"] a[href^="/admin/orders/"]')`), `${tag}: search page finds orders by number`);
await b.go(`${base}/admin/search?q=x`);
check(await b.ev(`document.body.innerText.includes('au moins deux')`), `${tag}: search explains the two-character minimum`);
await b.go(`${base}/admin/search?q=zzzzqqqq`);
check(await b.ev(`document.body.innerText.includes('Aucun résultat')`), `${tag}: search says when nothing matches`);

// palette: keyboard only
await b.go(`${base}/admin/orders`);
await b.key("k", { meta: true });
const opened = await b.wait("document.querySelector('dialog.palette')?.open === true", 6000);
check(opened, `${tag}: Cmd+K opens the palette`);
if (opened) {
  check(await b.ev(`document.activeElement?.matches('[data-palette-input]')`), `${tag}: focus is in the palette's field`);
  await b.type("C-2026");
  check(await b.wait(`!!document.querySelector('[data-palette-row^="/admin/orders/"]')`, 6000), `${tag}: palette finds orders`);
  check(await b.ev(`document.querySelector('[role=option][aria-selected=true]')?.dataset.paletteRow?.startsWith('/admin/orders/')`), `${tag}: first hit is selected`);
  await b.key("ArrowDown");
  check(await b.ev(`[...document.querySelectorAll('[role=option]')].findIndex((o) => o.getAttribute('aria-selected') === 'true') === 1`), `${tag}: arrow moves the selection`);
  await b.key("ArrowUp");
  const target = await b.ev(`document.querySelector('[role=option][aria-selected=true]')?.dataset.paletteRow`);
  await b.key("Enter");
  check(await b.wait(`location.pathname === ${JSON.stringify(target)}`, 8000), `${tag}: Enter opens the selected hit`);
  check(await b.ev(`!document.querySelector('dialog.palette')?.open`), `${tag}: palette closes after opening`);
  await b.key("k", { meta: true });
  await b.wait("document.querySelector('dialog.palette')?.open === true", 4000);
  await b.key("Escape");
  check(await b.wait("!document.querySelector('dialog.palette')?.open", 3000), `${tag}: Esc closes the palette`);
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
    const small = await b.ev(`[...document.querySelectorAll('main button, main a, main input:not([type=hidden]), main select, main textarea, main summary')]
      .filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44)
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
