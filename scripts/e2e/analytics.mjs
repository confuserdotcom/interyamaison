// Phase 8b: site analytics, switched on against a stand-in PostHog on this machine.
//   npm run test:analytics    builds with the test keys, starts everything, runs both sizes (analytics-run.mjs)
// Not an e2e:* script: it needs a build of its own, with the statistics switched on.
// A visitor arrives from Instagram, opens the configurator, changes the glass and the size,
// opens the request form: each step reaches PostHog with no cookie, no stored id, no design
// in the address, and a private link sends nothing. On a product, "Ajouter" and "Commander" are
// counted (CON-376). The manager's dashboard then shows the
// site's funnel, its sources and pages, and exports them.
import { readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900", ph = "http://localhost:3199"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const events = async () => (await fetch(`${ph}/events`)).json();
const named = async (name) => (await events()).filter((e) => e.event === name);
await fetch(`${ph}/events`, { method: "DELETE" });

// ---- a visitor from Instagram
// No 3D: this test is about what is counted, not what is drawn. On the CI runner the 3D is drawn in
// software, and one key press could take longer than the 1.5 s the page waits before it counts a size,
// so the size was counted mid-move (CON-241). SLOW=6 slows the processor that much, to check it here.
const v = await open(w, h, { noWebgl: true });
if (process.env.SLOW) await v.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SLOW) });
await v.go(`${base}/fr/configurateur?s=round&w=70&f=black&utm_source=instagram&utm_campaign=hiver#top`);
await sleep(1500);
const views = await named("$pageview");
check(views.length === 1, `${tag} visit: one page view (${views.length})`);
const pv = views[0]?.properties ?? {};
check(pv.landing === true && pv.source === "instagram" && pv.page === "/configurateur", `${tag} visit: a landing from Instagram on the configurator (${JSON.stringify({ l: pv.landing, s: pv.source, p: pv.page })})`);
check(pv.$current_url === `${base}/fr/configurateur?utm_source=instagram&utm_campaign=hiver`, `${tag} visit: the address keeps the campaign, drops the design (${pv.$current_url})`);
check(pv.$process_person_profile === false && typeof views[0]?.distinct_id === "string", `${tag} visit: no person profile, a throwaway id`);
// the link names a shape, a size and a frame: opening it is not choosing them (CON-241)
const early = (await events()).filter((e) => /^configurator_(shape|finish|option|size)$/.test(e.event));
check(early.length === 0, `${tag} visit: opening a design's link counts no choice (${JSON.stringify(early.map((e) => [e.event, e.properties.shape ?? e.properties.value ?? e.properties.width]))})`);
check((await v.ev("document.cookie")) === "", `${tag} visit: no cookie in the browser`);
check((await v.ev("Object.keys(localStorage).filter((k) => /ph|posthog|distinct/i.test(k)).length")) === 0, `${tag} visit: nothing kept in local storage`);

// the glass, then the width with the keyboard: one finish event, one size event once it rests
// the glass sits in the closed "Cadre et verre" section: open it as a visitor would
await v.ev(`[...document.querySelectorAll('details')].find((d) => /Cadre et verre/.test(d.querySelector('summary')?.textContent ?? ''))?.querySelector('summary')?.setAttribute('data-e2e-finish', '')`);
await v.click("summary[data-e2e-finish]", { block: "end" }); // under the sticky 3D view on a phone
await sleep(300);
check(await v.ev("!!document.querySelector('summary[data-e2e-finish]')?.parentElement.open"), `${tag} configurator: "Cadre et verre" opens`);
await v.click('label.chip:has(input[name="glass"]:not(:checked))', { block: "end" });
check(await v.ev("!document.querySelectorAll('input[name=glass]')[0].checked"), `${tag} configurator: another glass is chosen`);
await sleep(500);
const fin = await named("configurator_finish");
check(fin.length === 1 && fin[0].properties.part === "glass", `${tag} configurator: the glass choice is counted (${JSON.stringify(fin.map((e) => e.properties))})`);
const focused = await v.ev(`(() => { const r = [...document.querySelectorAll('input[type=range]')].find((e) => /largeur|diamètre/i.test(e.closest('label')?.textContent ?? e.getAttribute('aria-label') ?? '')); if (!r) return false; r.focus(); return true; })()`);
check(focused, `${tag} configurator: the width slider is there`);
for (let i = 0; i < 4; i++) { await v.key("ArrowRight"); await sleep(100); }
check((await named("configurator_size")).length === 0, `${tag} configurator: no size event while the slider moves`);
await v.wait(`fetch(${JSON.stringify(ph)} + '/events').then((r) => r.json()).then((l) => l.some((e) => e.event === 'configurator_size'))`, 10000);
await sleep(2000); // and no second one after it
const size = await named("configurator_size");
check(size.length === 1 && typeof size[0].properties.band === "string", `${tag} configurator: one size event once it rests (${JSON.stringify(size.map((e) => e.properties))})`);
// a finish picked right after a size, before the size has rested: both are counted
await v.ev(`[...document.querySelectorAll('input[type=range]')].find((e) => /largeur|diamètre/i.test(e.closest('label')?.textContent ?? e.getAttribute('aria-label') ?? '')).focus()`);
await v.key("ArrowRight");
await v.ev(`document.querySelector('label.chip:has(input[name="glass"]:not(:checked))').click()`);
await v.wait(`fetch(${JSON.stringify(ph)} + '/events').then((r) => r.json()).then((l) => l.filter((e) => e.event === 'configurator_size').length > 1)`, 10000);
{ const [s2, f2] = [(await named("configurator_size")).length, (await named("configurator_finish")).length]; check(s2 === 2 && f2 === 2, `${tag} configurator: a size and a finish chosen right after it are both counted (${s2}, ${f2})`); }
check(new Set((await events()).map((e) => e.distinct_id)).size === 1, `${tag} configurator: the page keeps one id for its own events`);

// the request fields open from their own button; "Commander cette pièce" orders instead (CON-21)
const cta = await v.ev(`(() => { const b = [...document.querySelectorAll('button.quote-open')].find((e) => e.offsetParent); if (!b) return null; b.setAttribute('data-e2e-cta', ''); return b.textContent; })()`);
check(!!cta, `${tag} configurator: the request button is there (${cta})`);
await v.click("[data-e2e-cta]", { block: "end" });
check(await v.wait("!!document.querySelector('.studio-request input[name=name]')"), `${tag} configurator: it opens the request form`);
await sleep(800);
check((await named("configurator_quote_open")).length === 1, `${tag} configurator: opening the request form is counted`);

// ---- the product page: "Ajouter" then "Commander", counted for the redesign proof (CON-376)
await fetch(`${ph}/events`, { method: "DELETE" });
await v.go(`${base}/fr/produit/miroir-organique-laiton`);
await sleep(1500);
await v.click(".buy-add", { block: "center" });
await sleep(300);
await v.click(".buy-now", { block: "center" });
await v.wait("location.pathname === '/fr/commande'", 8000);
await sleep(500);
const adds = await named("add_to_cart");
check(adds.length === 1 && adds[0].properties.via === "add" && adds[0].properties.slug === "miroir-organique-laiton" && adds[0].properties.value > 0,
  `${tag} product: "Ajouter" is counted once, as via add (${JSON.stringify(adds.map((e) => e.properties))})`);
const buys = await named("buy_now");
check(buys.length === 1 && buys[0].properties.slug === "miroir-organique-laiton", `${tag} product: "Commander" is counted, though the piece was already in the cart (${buys.length})`);
await fetch(`${ph}/events`, { method: "DELETE" });
await v.go(`${base}/fr/produit/miroir-organique-laiton`);
await sleep(1500);
await v.click(".buy-now", { block: "center" });
await v.wait("location.pathname === '/fr/commande'", 8000);
await sleep(500);
const direct = await named("add_to_cart");
check(direct.length === 1 && direct[0].properties.via === "buy_now" && (await named("buy_now")).length === 1, `${tag} product: "Commander" alone counts one add, via buy_now (${JSON.stringify(direct.map((e) => e.properties))})`);
await v.ev("localStorage.clear(); true");
await fetch(`${ph}/events`, { method: "DELETE" });
await v.go(`${base}/fr/configurateur`);
await sleep(1200);

// ---- a new page load is a new id; another page from the site is not a new visit
await v.go(`${base}/fr`);
await sleep(1200);
const all = await events();
check(new Set(all.map((e) => e.distinct_id)).size === 2, `${tag} visit: a new page load gets a new id`);
// the private link and the admin send nothing
const before = all.length;
await v.go(`${base}/suivi/not-a-real-token`);
await v.go(`${base}/admin/login`);
await sleep(1000);
check((await events()).length === before, `${tag} private: the client's link and the admin send nothing`);
await v.close();

// ---- the manager reads it on the dashboard
const m = await open(w, h);
await m.go(`${base}/admin/login`);
await m.fill('input[name="email"]', team.manager.email);
await m.fill('input[name="password"]', team.manager.password);
await m.click("[data-login]");
await m.wait("!location.pathname.startsWith('/admin/login')");
await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
await m.click("[data-verify]");
await m.wait("location.pathname === '/admin'");
await m.go(`${base}/admin/dashboard`);
await m.click('[data-section="site"] summary'); // folded under the tab's own cards (CON-187)
const text = async (sel) => String(await m.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).replace(/\s+/g, " ");
check(await m.ev("!!document.querySelector('[data-site-funnel]') && !document.querySelector('[data-site-off]')"), `${tag} dashboard: the site's funnel is shown`);
check((await text('[data-site-funnel] [data-bar="visits"]')).includes("230"), `${tag} dashboard: 230 visits`);
check((await text('[data-site-funnel] [data-bar="configurator"]')).includes("65 %"), `${tag} dashboard: configurator opened, 65 % of visits`);
check((await text("[data-site-sources]")).includes("Instagram") && (await text("[data-site-pages]")).includes("/configurateur"), `${tag} dashboard: sources and pages`);
check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} dashboard: no sideways scroll`);
const q = await (await fetch(`${ph}/queries`)).json();
check(q.some((x) => x.includes("Africa/Casablanca")), `${tag} dashboard: asks PostHog in Oujda's days`);
const csv = await m.ev(`fetch("/admin/dashboard/export?tab=sales&p=month").then((r) => r.text())`);
check(csv.includes("Visites du site;230") && csv.includes("Visites : Instagram;140"), `${tag} csv: the site part`);
await m.close();
process.exit(done());
