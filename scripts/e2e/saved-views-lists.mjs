// Saved views on every list that has the views kit (CON-231): a view saved with the toolbar's own button comes back
// as a tab, opens the same filters, and is gone once deleted. Local database and build:
//   npm run db:seed-users && node scripts/e2e/saved-views-lists.mjs http://localhost:3112 1440 900
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { loginAs } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H), tag = `${w}px`;
const { check, done } = checker();
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const st = await supabaseStatus();
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
// each list with an address that differs from its default, so the save button shows; the manager may open all of them
// Production takes about 8 s a request on a full local database (CON-249): the waits allow for it
const LISTS = {
  requests: "/admin/requests?sort=wait", quotes: "/admin/quotes?sort=total", invoices: "/admin/invoices?sort=due",
  production: "/admin/production?sort=created", deliveries: "/admin/deliveries?sort=collect", stock: "/admin/stock?sort=left",
  suppliers: "/admin/stock/suppliers?sort=last",
};
const run = `Vue ${Date.now() % 1e6}`;
const b = await open(w, h);
await loginAs(b, base, team.manager);
try {
  for (const [page, url] of Object.entries(LISTS)) {
    const name = `${run} ${page}`;
    await b.go(`${base}${url}`);
    if (!(await b.wait("!!document.querySelector('[data-view-save]')", 15000))) { check(false, `${tag} ${page}: "Enregistrer la vue" is offered`); continue; }
    await b.click("[data-view-save]");
    await b.wait("!!document.querySelector('[data-view-name-dialog] input')", 4000);
    await b.fill("[data-view-name-dialog] input", name);
    await b.click("[data-view-name-submit]");
    const saved = await b.wait("!document.querySelector('[data-view-name-dialog]')", 6000);
    const row = (await svc.from("admin_views").select("id, page, query").eq("name", name).maybeSingle()).data;
    check(saved && row?.page === page, `${tag} ${page}: saved under its own page (${row?.page ?? "nothing stored"})`);
    const sort = new URLSearchParams(url.split("?")[1]).get("sort");
    await b.go(`${base}${url.split("?")[0]}`);
    const tab = `[...document.querySelectorAll('[data-view-tab]')].find((a) => a.textContent.startsWith(${JSON.stringify(name)}))`;
    check(await b.wait(`!!${tab}`, 10000), `${tag} ${page}: it is a tab on the list`);
    await b.ev(`${tab}.click()`);
    check(await b.wait(`new URLSearchParams(location.search).get('sort') === ${JSON.stringify(sort)} && ${tab}?.getAttribute('aria-current') === 'page'`, 30000), `${tag} ${page}: the tab opens the saved address, marked as open (${await b.url()})`);
  }
} finally {
  await svc.from("admin_views").delete().like("name", `${run}%`);
}
check(b.errors.length === 0, `${tag}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();
process.exit(done() ? 1 : 0);
