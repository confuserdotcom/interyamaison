// Phase 3: from a configurator request to a paid order, with real clicks and
// typing, against a local build with a local database:
//   npm run db:seed-users && node scripts/e2e/quotes.mjs http://localhost:3112 390 844
import { readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { formState } from "./formState.mjs";
import { loginAs, signedIn } from "./login.mjs";
import { confirmStep, draftSaved, handOver, inMore, pickMore, pickStep, sendLink } from "./record.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const phone = `06 ${tail.replace(/(\d{2})(?=\d)/g, "$1 ")}`;
const year = new Intl.DateTimeFormat("en", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date());
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca" }).format(new Date());

// the navigation on phone only: 44 px is the touch rule, and the desk sidebar's denser rows are
// mouse targets (the same rule as admin.mjs, CON-40)
const screenRules = async (b, name, scope = w < 768 ? "main, nav" : "main") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const sel = scope.split(",").flatMap((s) => ["button", "a.btn", "input:not([type=hidden])", "select", ...(s.trim() === "nav" ? ["a"] : [])].map((x) => `${s.trim()} ${x}`)).join(",");
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})]
    .filter((e) => e.offsetParent)
    .map((e) => [e, (e.type === "radio" || e.type === "checkbox") ? e.closest("label") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < 44)
    .map(([e]) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

// the shared sign-in (it waits for the form, then for a settled page, CON-361), and a line that says
// whether it got past the two-step code, so a failed sign-in is named here and not later (CON-399)
const login = async (b, who) => check(signedIn(await loginAs(b, base, who)), `${tag} sign-in: ${who.email}`);
const data = (b, sel, key) => b.ev(`document.querySelector(${JSON.stringify(sel)})?.dataset[${JSON.stringify(key)}] ?? null`);

// ---- a configurator request, sent by a visitor
let request;
{
  const b = await open(w, h);
  await b.go(`${base}/fr/configurateur?s=round&w=70&h=70&f=oak&l=back`);
  await sleep(1500);
  // the "ask for a quote" button is a text button in .studio-actions; it has no class of its own
  check(await b.ev(`(() => { const x = [...document.querySelectorAll('.studio-actions button')].find((e) => e.textContent.trim() === "Demander un devis pour cette pièce"); x?.click(); return !!x; })()`), `${tag} studio: the quote request opens`);
  // wait for the panel, not a fixed time: on a slow runner it opened later than 300 ms (CON-244)
  await b.wait(`!!document.querySelector('.studio-request input[name="name"]')`, 10000);
  await b.fill('.studio-request input[name="name"]', "Karim Alaoui");
  await b.fill('.studio-request input[name="phone"]', phone);
  await b.tick('.studio-request input[name="consent"]', { block: "end" });
  await b.click(".studio-request button[data-request]", { block: "end" });
  const sent = await b.wait("!!document.querySelector('[data-request-sent]')", 15000);
  check(sent, `${tag} studio: the request is sent`);
  if (!sent) console.log(`  the form shows: ${await formState(b, ".studio-panel")}`);
  request = await b.ev(`document.querySelector('[data-request-sent]').dataset.requestSent`);
  b.close();
}

const b = await open(w, h);
await login(b, team.staff);

// ---- a quote from the request: the design is the first line, the price is typed
await b.go(`${base}/admin/requests/${request}`);
await b.click("[data-new-quote]");
check(await b.wait(`/^\\/admin\\/quotes\\/DV-${year}-\\d{4}$/.test(location.pathname)`), `${tag} quote: "Faire un devis" opens a new draft`);
const q1 = (await b.url()).split("/").pop();
// the address changes before the draft is drawn
await b.wait(`!!document.querySelector('[data-line="1"] input[name="label"]')`, 10000);
check((await b.ev(`document.querySelector('[data-line="1"] input[name="label"]').value`)) === "Miroir sur mesure, forme ronde", `${tag} quote: the design names the first line`);
await b.click('[data-line="1"] [data-line-more]');
check((await b.ev(`document.querySelector('[data-line="1"] textarea').value`)).includes("Dimensions : "), `${tag} quote: the design's sizes are in its detail`);
check(!!(await b.ev(`!!document.querySelector('[data-send-blocked]')`)), `${tag} quote: an unpriced quote can't be sent`);
check(!(await b.ev(`!!document.querySelector('input[name="discount"]')`)), `${tag} quote: staff don't see a discount field`);
await screenRules(b, "quote draft");

await b.fill('[data-line="1"] input[name="price"]', "2 400");
await b.click('[data-add="delivery"]');
await b.fill('[data-line="2"] input[name="price"]', "150");
// nothing to press: it saves itself, and the amounts are the server's
check(await b.wait(`document.querySelector('[data-quote-editor] [data-total]')?.dataset.total === "255000"`), `${tag} quote: the server's total comes back (2 550 MAD)`);
check(await draftSaved(b), `${tag} quote: the draft saved itself, it can be sent`);
check(await b.ev(`document.querySelector('[data-draft]').textContent.includes("Brouillon enregistré")`), `${tag} quote: it says so`);
check(!(await b.ev(`!!document.querySelector('[data-save]')`)), `${tag} quote: no Save button`);
check(await b.ev(`document.querySelectorAll('[data-record-header] [data-record-action="primary"]').length === 1`), `${tag} quote: one primary`);

// a wrong price is not saved, its line is named, and fixing it is enough
await b.fill('[data-line="2"] input[name="price"]', "cent");
check(await b.wait(`document.querySelector('[data-draft]')?.dataset.draft === "failed" && document.querySelector('[data-line-error]')?.textContent.includes("Ligne 2")`), `${tag} quote: a wrong price names its line`);
check(await b.ev(`document.querySelector('[data-line="2"]').hasAttribute('data-bad') && document.querySelector('[data-record-action="primary"]').disabled`), `${tag} quote: the line is marked, and nothing can be sent`);
await b.fill('[data-line="2"] input[name="price"]', "150");
check(await draftSaved(b), `${tag} quote: fixed, it saves again by itself`);

// the keyboard: Enter adds a line and puts the cursor in it; an empty one is not saved
await b.ev(`document.querySelector('[data-line="2"] input[name="price"]').focus()`);
await b.key("Enter");
check(await b.wait(`document.activeElement === document.querySelector('[data-line="3"] input[name="label"]')`, 3000), `${tag} quote: Enter adds a line, the cursor is in it`);
await b.go(`${base}/admin/quotes/${q1}`);
check(await b.ev(`document.querySelectorAll('[data-line]').length === 2 && document.querySelector('[data-line="1"] input[name="price"]').value === "2400"`), `${tag} quote: after a reload everything typed is there, the empty line is not`);

// two tabs on one draft: the second is told, and the first one's work is not overwritten
{
  const other = await open(w, h);
  await login(other, team.manager);
  await other.go(`${base}/admin/quotes/${q1}`);
  await b.fill('[data-quote-conditions] input[name="lead_time"]', "3 semaines");
  check(await draftSaved(b), `${tag} two tabs: the first one saves`);
  await other.fill('[data-quote-conditions] input[name="lead_time"]', "10 semaines");
  check(await other.wait(`!!document.querySelector('[data-draft-conflict]')`, 10000), `${tag} two tabs: the second is told it changed elsewhere`);
  await other.click("[data-draft-conflict] button");
  check(await other.wait(`document.querySelector('[data-quote-conditions] input[name="lead_time"]')?.value === "3 semaines" && !document.querySelector('[data-draft-conflict]')`, 10000), `${tag} two tabs: Recharger shows what the first one wrote`);
  other.close();
}

// sending asks, with the server's total and the client's number
await b.ev(`window.open = (u) => { window.__opened = u; return null; }`);
await b.click('[data-send="whatsapp"]');
check(await b.wait(`document.querySelector('[data-send-total]')?.dataset.sendTotal === "255000"`, 4000), `${tag} send: the question shows the total`);
if (w < 768) await screenRules(b, "send question", "[role=alertdialog]");
await b.key("Escape");
check(await b.wait(`!document.querySelector('[data-send-confirm]')?.checkVisibility()`, 4000) && await b.ev(`!window.__opened && document.querySelector('[data-quote-status]').dataset.quoteStatus === "draft"`), `${tag} send: Escape sends nothing`);
await b.click('[data-send="whatsapp"]');
await b.wait(`!!document.querySelector('[data-send-confirm]')?.checkVisibility()`, 4000);
await b.click("[data-send-confirm]");
check(await b.wait(`document.querySelector('[data-quote-status]')?.dataset.quoteStatus === "sent"`, 10000), `${tag} send: confirmed, it is marked sent`);
const wa = await b.ev(`window.__opened ?? ""`);
check(wa.startsWith("https://wa.me/") && decodeURIComponent(wa).includes(q1) && decodeURIComponent(wa).replace(/\s/g, " ").includes("Total : 2 550 MAD"), `${tag} send: WhatsApp carries the quote and its total`);
check(!(await b.ev(`!!document.querySelector('[data-quote-editor]')`)), `${tag} quote: a sent quote can't be edited`);

await b.go(`${base}/admin/requests/${request}`);
check(await b.ev(`document.querySelector('[data-status]')?.dataset.status === "quoted"`), `${tag} request: it moves to "Devis envoyé"`);
check(await b.ev(`!!document.querySelector('[data-event="quote"] a[href="/admin/quotes/${q1}"]')`), `${tag} request: the timeline links the quote`);

// ---- a new version: the old one is kept and retired when the new one goes out
await b.go(`${base}/admin/quotes/${q1}`);
await pickMore(b, "Faire une nouvelle version");
check(await b.wait(`location.pathname !== "/admin/quotes/${q1}" && /DV-/.test(location.pathname)`), `${tag} version: a new draft opens`);
const q2 = (await b.url()).split("/").pop();
await b.fill('[data-line="1"] input[name="price"]', "2 300");
await draftSaved(b);
check(await handOver(b), `${tag} version: handed over by hand, it is marked sent`);
await b.go(`${base}/admin/quotes/${q1}`);
check(await b.ev(`document.querySelector('[data-quote-status]')?.dataset.quoteStatus === "superseded"`), `${tag} version: the first quote is now "Remplacé"`);

// ---- the client accepts: an order with the price frozen
await b.go(`${base}/admin/quotes/${q2}`);
await screenRules(b, "sent quote");
await b.click("[data-accept]");
check(await b.ev(`document.querySelector('[data-accept-form]')?.textContent.includes("2 450")`), `${tag} accept: the price is shown before the order is made`);
await b.click("[data-accept-form] button.btn:not(.btn-quiet)");
check(await b.wait(`/^\\/admin\\/orders\\/C-${year}-\\d{4}$/.test(location.pathname)`, 10000), `${tag} accept: the order opens`);
const order = (await b.url()).split("?")[0].split("/").pop();
// the address changes before the order page has drawn: wait for it, not just for the URL
check(await b.wait(`!!document.querySelector('[data-left]')`, 10000), `${tag} order: the page has drawn`);
check((await data(b, "[data-left]", "left")) === "245000", `${tag} order: 2 450 MAD left to pay`);
check((await data(b, "[data-deposit-state]", "depositState")) === "due", `${tag} order: the deposit is due`);
check((await sendLink(b, "Rappeler l'acompte"))?.startsWith("https://wa.me/"), `${tag} order: a WhatsApp reminder is ready in "Envoyer"`);
check(!(await inMore(b, "Changer le prix")), `${tag} order: staff can't change the price`);
// CON-183: one solid button, and five buttons at most before the form is opened
check(await b.ev(`document.querySelectorAll('[data-record-header] [data-record-action="primary"]').length === 1`), `${tag} order: one primary`);
const buttons = await b.ev(`[...document.querySelectorAll('[data-order-page] :is(button, a.btn, a[data-record-action])')].filter((e) => e.checkVisibility() && !e.closest('[data-order-tabs]') && !e.matches('[data-step-control]')).map((e) => e.getAttribute('aria-label') ?? e.textContent.trim())`);
check(buttons.length <= 5, `${tag} order: five buttons at most (${buttons.join(", ")})`);
await screenRules(b, "order");

// ---- payments: too much is refused; the deposit; the balance with the courier
await b.click('[data-next="payment"]');
check((await b.ev(`document.querySelector('[data-payment-form] input[name="amount"]').value`)) === "1225", `${tag} pay: the form starts with the deposit due (1 225)`);
await screenRules(b, "payment form", "[data-payment-form]");
// a refusal keeps the rest of the form (a cheque used to come back as cash), and the record's own button does not close it
await b.ev(`document.querySelector('[data-payment-form] select[name="method"]').value = "cheque"`);
await b.fill('[data-payment-form] input[name="note"]', "n° 884412");
await b.click('[data-next="payment"]');
check(await b.ev(`document.querySelector('[data-payment-form] input[name="note"]')?.value === "n° 884412"`), `${tag} pay: tapping "Encaisser" again keeps the form open`);
await b.fill('[data-payment-form] input[name="amount"]', "9 999");
await b.click("[data-payment-form] button.btn:not(.btn-quiet)");
check(await b.wait(`document.querySelector('[data-payment-form] [role=alert]')?.textContent.includes("plus que ce qui reste")`), `${tag} pay: more than what is left is refused`);
check(await b.ev(`document.querySelector('[data-payment-form] select[name="method"]').value + document.querySelector('[data-payment-form] input[name="note"]').value`) === "chequen° 884412", `${tag} pay: the refused form keeps the method and the note`);
await b.ev(`document.querySelector('[data-payment-form] select[name="method"]').value = "cash"`);
await b.fill('[data-payment-form] input[name="amount"]', "1 225");
await b.click("[data-payment-form] button.btn:not(.btn-quiet)");
check(await b.wait(`document.querySelector('[data-deposit-state]')?.dataset.depositState === "paid"`, 10000), `${tag} pay: the deposit is received`);
check((await data(b, "[data-left]", "left")) === "122500", `${tag} pay: 1 225 MAD left`);

await b.click("[data-pay]");
await b.click('[data-payment-form] input[value="balance"]');
check((await b.ev(`document.querySelector('[data-payment-form] input[name="amount"]').value`)) === "1225", `${tag} pay: the balance starts at what is left`);
await b.ev(`document.querySelector('[data-payment-form] select[name="method"]').value = "cod"`);
await b.fill('[data-payment-form] input[name="note"]', "Amana");
await b.click("[data-payment-form] button.btn:not(.btn-quiet)");
check(await b.wait(`!!document.querySelector('[data-courier-paid]')`, 10000), `${tag} pay: cash on delivery waits with the courier`);
check((await data(b, "[data-left]", "left")) === "0" && !(await b.ev(`!!document.querySelector('[data-paid]')`)), `${tag} pay: nothing left to collect, but not paid yet`);
await b.click("[data-courier-paid] button");
check(await b.wait(`!!document.querySelector('[data-paid]')`, 10000), `${tag} pay: once the courier pays, the order is paid`);

// ---- the promised date saves itself
// a date picked in the browser's calendar: a whole value at once, the focus still in the field
await b.ev(`(() => { const e = document.querySelector('[data-record-facts] input[type="date"]'); e.focus();
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, "${today}"); e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
check(await b.wait(`(document.querySelector('.adm-toasts')?.innerText ?? '').includes("Date promise au client →")`, 8000), `${tag} date: saved without a button, the toast says so`);

// ---- steps ask first, and a stale answer is refused
await b.go(`${base}/admin/orders/${order}`);
check(await b.ev(`document.querySelector('[data-record-facts] input[type="date"]').value`) === today, `${tag} date: it is still there after a reload`);
check(await pickStep(b, "En fabrication"), `${tag} step: picking one asks first`);
check(await b.ev(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "confirmed"`), `${tag} step: nothing moves before the answer`);
{
  const m = await open(w, h);
  await login(m, team.manager);
  await m.go(`${base}/admin/orders/${order}`);
  check(await inMore(m, "Changer le prix"), `${tag} manager: the manager can change the price`);
  await pickStep(m, "En attente");
  await confirmStep(m);
  check(await m.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "on_hold"`), `${tag} step: the manager puts it on hold`);
  m.close();
}
await confirmStep(b);
check(await b.wait(`document.querySelector('[data-step-field]')?.textContent.includes("vient de modifier")`), `${tag} step: a stale save is refused and says who`);
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "on_hold"`), `${tag} step: the page shows the other person's choice`);
await pickStep(b, "En fabrication");
await confirmStep(b);
check(await b.wait(`document.querySelector('[data-order-status]')?.dataset.orderStatus === "in_production"`), `${tag} step: asked again, it saves`);
await b.tab("historique");
// the page fits the screen (a wide tab bar once pushed it past a phone's edge), and the open tab,
// the last one, is in sight inside the sideways-scrolling bar
check(await b.ev(`document.documentElement.scrollWidth <= innerWidth`), `${tag} order: no sideways scroll`);
check(await b.ev(`(() => { const r = document.querySelector('[data-order-tabs] [aria-current="true"]')?.getBoundingClientRect(); return !!r && r.left >= 0 && r.right <= innerWidth; })()`), `${tag} order: the open tab is in sight`);
check(await b.ev(`document.querySelectorAll('[data-event="payment"]').length === 2 && !!document.querySelector('[data-event="courier_paid"]')`), `${tag} order: payments are in the history`);

// ---- the standing facts show once, outside the tabs (CON-131): a rail beside them on a wide
// screen, a compact block above them on a phone
const wide = w >= 1100;
await b.go(`${base}/admin/orders/${order}`);
for (const t of ["paiements", "fabrication", "livraison", "documents", "historique"]) {
  await b.tab(t);
  const side = await b.ev(`(() => {
    const s = document.querySelector('[data-record-facts]').getBoundingClientRect(), p = document.querySelector('[data-tab-panel]').getBoundingClientRect();
    const n = (q) => document.querySelectorAll(q).length;
    return { once: n('[data-step-field]') === 1 && n('[data-left]') === 1 && n('[data-record-facts] a[href^="/admin/clients/"]') === 1,
      inTab: !!document.querySelector('[data-tab-panel] :is([data-step-field], a[href^="/admin/clients/"])'), beside: s.left >= p.right, above: s.bottom <= p.top };
  })()`);
  check(side.once && !side.inTab, `${tag} order ${t}: each fact shows once, outside the tab`);
  check(wide ? side.beside : side.above, `${tag} order ${t}: the facts sit ${wide ? "beside" : "above"} the tabs`);
}

// ---- lists
await b.go(`${base}/admin/orders`);
// wait, as for the quotes list below: on a busy machine the list can still be streaming in (CON-232)
check(await b.wait(`document.querySelector('[data-order-number="${order}"]')?.closest('[data-view-section]')?.dataset.viewSection === "open"`), `${tag} orders: the order is in "En cours"`);
check(await b.ev(`!!document.querySelector('nav a[href="/admin/orders"][aria-current="page"]')`), `${tag} orders: the menu shows where we are`);
await screenRules(b, "orders");
await b.go(`${base}/admin/quotes?q=${q1}`);
check(await b.wait(`document.querySelector('[data-quote="${q1}"]')?.closest('[data-view-section]')?.dataset.viewSection === "replaced"`), `${tag} quotes: the replaced quote is under "Remplacés"`);
await screenRules(b, "quotes");
await b.go(`${base}/admin/requests/${request}`);
check(await b.ev(`document.querySelector('[data-status]')?.dataset.status === "won"`), `${tag} request: it is now "Commandée"`);
check(b.errors.length === 0, `${tag} staff: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();

// ---- the manager: a showroom quote from the client's card, with a discount
{
  const m = await open(w, h);
  await login(m, team.manager);
  await m.go(`${base}/admin/requests/${request}`);
  const client = await m.ev(`document.querySelector('a[href^="/admin/clients/"]')?.getAttribute("href")`);
  await m.go(`${base}${client}`);
  check(await m.ev(`!!document.querySelector('[data-client-sales] a[href="/admin/orders/${order}"]')`), `${tag} client: the card lists the order`);
  await m.click("[data-new-quote]");
  await m.wait(`/DV-/.test(location.pathname)`);
  await m.fill('[data-line="1"] input[name="label"]', "Miroir de showroom");
  await m.fill('[data-line="1"] input[name="price"]', "1000");
  await m.fill('[data-line="1"] input[name="discount"]', "100");
  check(await m.wait(`document.querySelector('[data-quote-editor] [data-total]')?.dataset.total === "90000"`), `${tag} manager: the discount comes off the total`);
  check(await draftSaved(m), `${tag} manager: a quote with a discount saves itself`);
  check(m.errors.length === 0, `${tag} manager: no console errors (${m.errors.slice(0, 2).join(" | ")})`);
  m.close();
}

process.exit(done() ? 1 : 0);
