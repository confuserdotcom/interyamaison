// Roles (D5): the artisan and the accountant sign in and see only their part of the admin.
//   node scripts/db/seed-users.mjs && node scripts/e2e/roles.mjs http://localhost:3113 1440 900
import { readFileSync } from "node:fs";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;

const login = async (b, u) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', u.email);
  await b.fill('input[name="password"]', u.password);
  await b.click("[data-login]");
  // the form keeps an empty alert box for its errors: only one with words in it is an answer
  await b.wait("!location.pathname.startsWith('/admin/login') || !!document.querySelector('[role=alert]')?.textContent.trim()", 15000);
};
const refused = async (b, path, who) => {
  await b.go(`${base}${path}`);
  check((await b.url()).startsWith("/admin?refuse=1"), `${tag}: ${who} is refused ${path}`);
};
const opens = async (b, path, who) => {
  await b.go(`${base}${path}`);
  check((await b.url()) === path, `${tag}: ${who} opens ${path} (got ${await b.url()})`);
};
const navText = (b) => b.ev("[...document.querySelectorAll('nav a')].map(a=>a.textContent.trim()).join('|')");

// artisan: no second step, no money, no clients
{
  const b = await open(w, h);
  await login(b, team.artisan);
  check((await b.url()) === "/admin", `${tag}: artisan lands on Today without a code (got ${await b.url()})`);
  const nav = await navText(b);
  for (const k of ["Commandes", "Clients", "Devis", "Rapports", "Réglages"]) check(!nav.includes(k), `${tag}: artisan has no ${k} link`);
  check(!(await b.ev("/\\d\\s?MAD|DH\\b/.test(document.querySelector('main, [role=main]').innerText)")), `${tag}: artisan's Today shows no amounts`);
  // nothing in the day's list that the server would refuse them (CON-324)
  check(!(await b.ev("!!document.querySelector(':is(main, [role=main]) a:is([href^=\"/admin/reviews\"], [href^=\"/admin/requests\"])')")), `${tag}: artisan's Today sends them to no review and no inbox`);
  await opens(b, "/admin/production", "artisan");
  await opens(b, "/admin/stock", "artisan");
  // the suppliers' page refuses them, and so does "Recevoir", which asks for a price (CON-324)
  const tabs = (x) => x.ev("[...document.querySelectorAll('[data-to]')].map((e) => e.dataset.to).join()");
  check(await tabs(b) === "materials,count,purchases", `${tag}: artisan's stock has no suppliers tab (${await tabs(b)})`);
  if (await b.ev("!!document.querySelector('[data-move-open]')")) {
    await b.click("[data-move-open]");
    check(await b.wait("!!document.querySelector('[data-move-form=count]')"), `${tag}: artisan's stock move starts on the count`);
    check(!(await b.ev("!!document.querySelector('[data-move-kind=receive], [data-move-cost]')")), `${tag}: and offers no reception and no price`);
  }
  // nothing on the workshop or the deliveries that the server would refuse (CON-227)
  for (const p of ["/admin/production", "/admin/deliveries"]) {
    await b.go(`${base}${p}`);
    await b.wait("!!document.querySelector('[data-view-bar], [data-first-run]')", 15000);
    const refused = await b.ev("[...document.querySelectorAll(':is(main, [role=main]) :is([data-board-move], [data-quick-out], [data-plan-delivery], input[type=checkbox], a[href^=\"/admin/orders/\"])')].filter((e) => e.checkVisibility()).length");
    check(refused === 0, `${tag}: artisan, ${p} offers nothing they may not do (${refused})`);
  }
  for (const p of ["/admin/orders", "/admin/clients", "/admin/quotes", "/admin/dashboard", "/admin/settings/users"]) await refused(b, p, "artisan");
  check(await b.ev("document.querySelector('[role=alert]')?.textContent.includes('Votre rôle n’ouvre pas cette page')"), `${tag}: artisan is told why`);
  await b.go(`${base}/admin/search?q=Test`);
  check(!(await b.ev("!!document.querySelector('[data-search-group=client], [data-search-group=order], [data-search-group=quote]')")), `${tag}: artisan's search finds no client, order or quote`);
  check(b.errors.length === 0, `${tag}: artisan, no console errors (${b.errors.slice(0, 2).join(" | ")})`);
  b.close();
}

// accountant: second step, reads sales and stock, no team or settings
{
  const b = await open(w, h);
  await login(b, team.accountant);
  check((await b.url()) === "/admin/mfa", `${tag}: accountant is asked for the code`);
  await b.fill('input[name="code"]', await freshCode(team.accountant.totpSecret));
  await b.click("[data-verify]");
  check(await b.wait("location.pathname === '/admin'"), `${tag}: accountant is in after the code`);
  await opens(b, "/admin/orders", "accountant");
  await opens(b, "/admin/stock", "accountant");
  check(await b.ev("!document.querySelector('[data-move-open]') && !document.querySelector('[data-to=count]')"), `${tag}: accountant reads the stock, with no move and no count to be refused (CON-324)`);
  for (const p of ["/admin/settings/users", "/admin/settings/automations", "/admin/production"]) await refused(b, p, "accountant");
  check(b.errors.length === 0, `${tag}: accountant, no console errors (${b.errors.slice(0, 2).join(" | ")})`);
  b.close();
}

process.exit(done() ? 1 : 0);
