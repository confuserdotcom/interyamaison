// UX audit crawler (CON-39): signs in as the seeded owner, loads demo data on the LOCAL database,
// visits every admin page at one size, and writes a screenshot plus a metrics line per page.
//   npm run db:seed-users && node scripts/e2e/audit-admin.mjs http://localhost:3114 1440 900 <outdir>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", out = "audit"] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(base)) throw new Error("audit runs against a local server only");
const w = Number(W), h = Number(H);
mkdirSync(out, { recursive: true });
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));

const b = await open(w, h);
await b.go(`${base}/admin/login`);
await b.fill('input[name="email"]', team.owner.email);
await b.fill('input[name="password"]', team.owner.password);
await b.click("[data-login]");
await b.wait("location.pathname === '/admin/mfa'");
await b.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
await b.click("[data-verify]");
await b.wait("location.pathname === '/admin'");

// demo data so lists are not empty (local DB only, guarded above)
await b.go(`${base}/admin/settings/demo`);
if (await b.ev("document.querySelector('[data-demo]')?.dataset.demo === 'empty'")) {
  await b.click("[data-demo-load]");
  await b.wait("document.querySelector('[data-demo]')?.dataset.demo === 'loaded'", 60000);
}

const lists = ["", "/requests", "/demandes", "/quotes", "/orders", "/orders?f=source:site", "/production", "/deliveries", "/calendar",
  "/invoices", "/sav", "/reviews", "/clients", "/stock", "/stock/commandes", "/stock/suppliers", "/stock/inventaire",
  "/produits", "/boutique", "/journal", "/dashboard", "/menu", "/search", "/notifications", "/settings", "/settings/users",
  "/settings/services", "/settings/automations", "/settings/billing", "/settings/ai", "/settings/assistant", "/settings/history"];
const details = { "/requests": "/admin/requests/", "/quotes": "/admin/quotes/", "/orders": "/admin/orders/", "/orders?f=source:site": "/admin/commandes/",
  "/sav": "/admin/sav/", "/clients": "/admin/clients/", "/stock": "/admin/stock/", "/produits": "/admin/produits/" };

const METRICS = `(()=>{
  const main=document.querySelector('main, [role=main]')||document.body; const vis=e=>e.offsetParent!==null;
  const btn=[...main.querySelectorAll('button,a.btn,[role=button]')].filter(vis);
  const small=[...document.querySelectorAll('button,a,input:not([type=hidden]),select')].filter(vis).filter(e=>e.getBoundingClientRect().height<44).length;
  return { title:document.title, h1:main.querySelector('h1')?.textContent.trim(), url:location.pathname,
    height:document.documentElement.scrollHeight, screens:+(document.documentElement.scrollHeight/innerHeight).toFixed(1),
    cards:main.querySelectorAll('.card,section').length, buttons:btn.length, primary:main.querySelectorAll('.btn-primary,[data-primary]').length,
    links:main.querySelectorAll('a').length, inputs:main.querySelectorAll('input:not([type=hidden]),select,textarea').length,
    headings:[...main.querySelectorAll('h2')].map(x=>x.textContent.trim()).slice(0,14), small, hscroll:document.documentElement.scrollWidth>innerWidth,
    empty:[...main.querySelectorAll('.empty,[data-empty]')].map(x=>x.textContent.trim().slice(0,80)) };})()`;

const rows = [];
const visit = async (path) => {
  await b.go(`${base}/admin${path}`);
  const m = await b.ev(METRICS);
  m.errors = b.errors.splice(0).slice(0, 3);
  const name = (path || "/today").replace(/\//g, "_").replace(/^_/, "");
  await b.shot(`${out}/${name}-${w}.png`, { full: true });
  rows.push(m); console.log(JSON.stringify(m));
};
for (const p of lists) {
  await visit(p);
  if (details[p]) {
    const href = await b.ev(`[...document.querySelectorAll(':is(main, [role=main]) a')].map(a=>a.getAttribute('href')).find(x=>x&&x.startsWith(${JSON.stringify(details[p])})&&!x.endsWith('/new'))`);
    if (href) await visit(href.replace("/admin", ""));
  }
}
writeFileSync(`${out}/metrics-${w}.json`, JSON.stringify(rows, null, 2));
b.close(); await sleep(100); process.exit(0);
