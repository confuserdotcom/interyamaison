// The tabs of every list (CON-185, spec D12): each opens, is marked as the open one, and shows as many rows as its count says.
// Needs the local database and a build:
//   npm run db:seed-users && node scripts/e2e/list-tabs.mjs http://localhost:3112 1440 900
import { readFileSync } from "node:fs";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const { check, done } = checker();
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const LISTS = ["requests", "orders", "quotes", "clients", "invoices", "deliveries", "production", "stock", "stock/suppliers"];

const b = await open(w, h);
await loginAs(b, base, team.manager);
for (const list of LISTS) {
  await b.go(`${base}/admin/${list}`);
  await b.wait("!!document.querySelector('[data-view-tabs]')", 20000);
  const tabs = await b.ev("[...document.querySelectorAll('[data-view-tab]')].map((a) => ({ key: a.dataset.viewTab, count: Number(a.dataset.count), href: a.getAttribute('href') }))");
  check(tabs.length > 1 && tabs[0].key === "all", `${tag} ${list}: tabs with counts (${tabs.map((t) => `${t.key} ${t.count}`).join(", ")})`);
  const wrong = [];
  for (const t of tabs) {
    await b.go(`${base}${t.href}`);
    const open = await b.wait(`document.querySelector('[data-view-tab][aria-current="page"]')?.dataset.viewTab === ${JSON.stringify(t.key)}`, 10000);
    // the table's caption counts its rows; an empty list has no table
    const rows = await b.ev(`Number((document.querySelector('[data-view-table] caption')?.textContent.match(/(\\d[\\d\\s]*)[^\\d]*$/)?.[1] ?? '0').replace(/\\s/g, ''))`);
    if (!open) wrong.push(`${t.key} is not marked open`);
    if (rows !== t.count) wrong.push(`${t.key} says ${t.count}, shows ${rows}`);
  }
  check(wrong.length === 0, `${tag} ${list}: every tab shows what it counts (${wrong.join("; ")})`);
  if (w < 768) {
    const small = await b.ev("[...document.querySelectorAll('[data-view-bar] a, [data-view-bar] button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).length");
    check(small === 0 && !(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${list}: 44 px targets, no sideways scroll`);
  }
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);
