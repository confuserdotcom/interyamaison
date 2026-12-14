// CON-132: click anywhere on a row of an admin table opens the row's record. The row's main link
// (a.dt-main) is stretched over the whole row by a CSS overlay, so a click on any plain cell lands
// on the link; the controls inside a row (the tick box) keep their own click.
// Usage: node scripts/e2e/table-row-click.mjs http://localhost:3112 1440 900   (then 390 844)
// Leave 30 s between two runs: the two-step code of one 30 s window is refused a second time.
import { checker, open, sleep } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base = "http://localhost:3112", w = "1440", h = "900"] = process.argv.slice(2);
const W = Number(w);
const tag = `${W}px`;
const { check, done } = checker();
const b = await open(W, Number(h));

// the demo week is the data to click on: it brings clients, orders and quotes
const ensureDemo = async () => {
  await b.go(`${base}/admin/settings/demo`);
  await b.wait("!!document.querySelector('[data-demo]')", 20000);
  const state = await b.ev("document.querySelector('[data-demo]')?.dataset.demo ?? ''");
  if (state === "empty") {
    await b.click("[data-demo-load]");
    check(await b.wait("/Démo chargée/.test(document.body.innerText)", 150000), `${tag} demo: the week loads`);
  }
};

// A plain cell of the first row: one that holds no control of its own. A click there must open the
// row, not tick a box — that is the whole point of the stretched link.
// A kit table (ViewTable) marks its rows `data-view-row` and may open each group with a heading row.
const plainCellSel = (table) => b.ev(`(() => {
  const tr = document.querySelector('${table} tbody tr[data-view-row]') ?? document.querySelector('${table} tbody tr');
  if (!tr) return null;
  const tds = [...tr.querySelectorAll(':scope > td')];
  const i = tds.findIndex((td) => !td.querySelector('a, button, input, select, label'));
  if (i < 0) return null;
  return tr.dataset.viewRow
    ? '${table} tr[data-view-row="' + tr.dataset.viewRow + '"] > td:nth-child(' + (i + 1) + ')'
    : '${table} tbody tr:nth-child(1) > td:nth-child(' + (i + 1) + ')';
})()`);

// The demo's rows may sit in a stage other than the page's default tab; walk the tabs until rows show.
const rowsOf = (table) => `document.querySelectorAll('${table} tbody tr').length`;
const cycleTabs = async (table, tabSel) => {
  if (await b.wait(rowsOf(table), 6000)) return true;
  const n = await b.ev(`document.querySelectorAll(${JSON.stringify(tabSel)}).length`);
  for (let i = 0; i < n; i++) {
    await b.ev(`document.querySelectorAll(${JSON.stringify(tabSel)})[${i}].click()`);
    if (await b.wait(rowsOf(table), 8000)) return true;
  }
  return false;
};

try {
  await loginAs(b, base);
  await ensureDemo();

  if (W >= 1024) {
    // ---- Orders: a plain cell opens the order, the tick box keeps its own click, Enter works
    // every stage at once (CON-133): the demo's orders show whatever stage they are in
    const ORDERS_ALL = `${base}/admin/orders?group=`;
    const orderRows = "!!document.querySelector('[data-orders-table] tr[data-view-row]')";
    await b.go(ORDERS_ALL);
    check(await b.wait(orderRows, 20000), `${tag} orders: the table has rows to click`);

    // the row's link stretches over it (ViewTable): read the cursor where a hand would hover, mid-row in a plain cell
    const hover = "(() => { const td = document.querySelector('[data-orders-table] tr[data-view-row] td:last-child'); const r = td.getBoundingClientRect(); return getComputedStyle(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)).cursor; })()";
    check(await b.ev(hover) === "pointer", `${tag} orders: a row shows the pointer cursor`);

    const cell = await plainCellSel("[data-orders-table]");
    check(!!cell, `${tag} orders: a plain cell exists in the first row`);
    if (cell) {
      await b.click(cell);
      check(await b.wait("location.pathname !== '/admin/orders'", 8000).then(() => true, () => false), `${tag} orders: clicking a plain cell opens the order`);
      await b.go(ORDERS_ALL);
      await b.wait(orderRows, 20000);
      await sleep(400);
    }

    // The tick box ticks without navigating: it sits above the overlay and keeps its own click
    const hasBox = await b.ev("!!document.querySelector('[data-orders-table] tbody input[type=checkbox]')");
    if (hasBox) {
      await b.click("[data-orders-table] tbody input[type=checkbox]");
      check(await b.ev("location.pathname") === "/admin/orders" && await b.ev("document.querySelector('[data-orders-table] tbody input[type=checkbox]').checked"), `${tag} orders: the tick box ticks without navigating`);
      await b.ev("document.querySelector('[data-orders-table] tbody input[type=checkbox]').click()"); // leave the list as found
      await sleep(300);
    } else {
      console.log(`(no ready order to tick on this page; the tick-box check is skipped)`);
    }

    // The keyboard path: Enter on the focused row link opens the record
    await b.ev("document.querySelector('[data-orders-table] tbody a.dt-main')?.focus()");
    await b.key("Enter");
    check(await b.wait("location.pathname !== '/admin/orders'", 8000).then(() => true, () => false), `${tag} orders: Enter on the row link opens the order`);

    // ---- Quotes: same pattern on the quotes table
    await b.go(`${base}/admin/quotes`);
    await b.wait("!!document.querySelector('[data-quotes-table]')", 20000);
    check(await cycleTabs("[data-quotes-table]", "ul.subnav.tabs a"), `${tag} quotes: the table has rows to click`);
    const qcell = await plainCellSel("[data-quotes-table]");
    check(!!qcell, `${tag} quotes: a plain cell exists in the first row`);
    if (qcell) {
      await b.click(qcell);
      check(await b.wait("location.pathname.startsWith('/admin/quotes/')", 8000).then(() => true, () => false), `${tag} quotes: clicking a plain cell opens the quote`);
    }

    // ---- Clients: the ViewTable kit table (it has its own overlay)
    await b.go(`${base}/admin/clients`);
    await b.wait("!!document.querySelector('tr[data-view-row]')", 20000);
    const ccell = await plainCellSel("[data-view-table] table");
    check(!!ccell, `${tag} clients: a plain cell exists in the first row`);
    if (ccell) {
      await b.click(ccell);
      check(await b.wait("location.pathname.startsWith('/admin/clients/')", 8000).then(() => true, () => false), `${tag} clients: clicking a plain cell opens the client`);
    }
  } else {
    // On a phone the Orders view keeps its table with fewer columns (CON-133): a tap anywhere on a row opens it
    await b.go(`${base}/admin/orders?group=`);
    check(await b.wait("!!document.querySelector('[data-orders-table] tr[data-view-row]')", 20000), `${tag} orders: the rows show on a phone`);
    check(await b.ev("document.documentElement.scrollWidth <= window.innerWidth + 1"), `${tag} no sideways scroll on the list`);
    const pcell = await plainCellSel("[data-orders-table]");
    await b.click(pcell ?? "[data-orders-table] tr[data-view-row] a.dt-main");
    check(await b.wait("location.pathname !== '/admin/orders'", 8000).then(() => true, () => false), `${tag} orders: tapping a row opens the order`);
  }
  check(b.errors.length === 0, `${tag} no console errors${b.errors.length ? `: ${b.errors.slice(0, 2).join(" | ")}` : ""}`);
} finally {
  b.close();
}
process.exit(done() ? 1 : 0);