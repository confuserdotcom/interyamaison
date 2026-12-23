// Phase 2: a request typed on the public site reaches the inbox, and the team
// answers it, with real clicks and typing, against a local build:
//   npm run db:seed-users && node scripts/e2e/requests.mjs http://localhost:3112 390 844
import { readFileSync } from "node:fs";
import { checker, open, sleep, underIcons } from "./browser.mjs";
import { freshCode } from "./login.mjs";
import { sendButton } from "./record.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;
// a fresh client every run, so the test never meets an older one
const tail = String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const phone = `06 ${tail.replace(/(\d{2})(?=\d)/g, "$1 ")}`;
const year = new Intl.DateTimeFormat("en", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date());

/** the same design rules as the phase 1 test; a radio or checkbox is as big as its label */
const screenRules = async (b, name, scope = "main, nav") => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const sel = scope.split(",").flatMap((s) => ["button", "a.btn", "input:not([type=hidden])", "select", ...(s.trim() === "nav" ? ["a"] : [])].map((x) => `${s.trim()} ${x}`)).join(",");
  // the 44 px rule is for fingers: on desk the sidebar and tabs are compact by design (CON-46)
  if (w >= 640) return;
  const small = await b.ev(`[...document.querySelectorAll(${JSON.stringify(sel)})]
    .filter((e) => e.offsetParent)
    .map((e) => [e, (e.type === "radio" || e.type === "checkbox") ? e.closest("label") ?? e : e])
    .filter(([, t]) => t.getBoundingClientRect().height < 44)
    .map(([e]) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is 44px tall (${small.join(", ")})`);
};

const login = async (b, who) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login')");
  if (who.totpSecret) {
    await b.fill('input[name="code"]', await freshCode(who.totpSecret));
    await b.click("[data-verify]");
    await b.wait("location.pathname === '/admin'");
  }
};

let fromContact, fromStudio;

// ---- the public contact page
{
  const b = await open(w, h);
  await b.go(`${base}/fr/contact?pour=commande`);
  const hidden = await underIcons(b, ".contact-form");
  check(hidden.length === 0, `${tag} contact: what is typed stays clear of the icons (${hidden.join(", ")})`);
  // wait past MIN_OPEN_MS (2.5 s) before the real send: a submit inside
  // the first seconds is taken for a robot and silently "succeeds" (CON-51)
  await sleep(3000);
  await b.click('.contact-form button[type="submit"]');
  check(await b.wait("document.querySelectorAll('.contact-form [aria-invalid=true]').length >= 3"), `${tag} contact: sending it empty marks the fields to fix`);
  check(await b.ev(`document.activeElement?.name === "name"`), `${tag} contact: focus goes to the first field to fix`);
  await screenRules(b, "contact form with errors", ".contact-form");

  await b.fill('input[name="name"]', "Salma Benali");
  await b.fill('input[name="phone"]', phone);
  await b.fill('input[name="email"]', "salma.e2e@example.com");
  await b.fill('input[name="city"]', "Berkane");
  await b.fill('textarea[name="message"]', "Un miroir arche de 80 × 180 cm pour l’entrée.");
  await b.click('.contact-form button[type="submit"]');
  check(await b.wait("!!document.querySelector('.field-consent [aria-invalid=true]')"), `${tag} contact: no consent, no request`);
  check(await b.ev(`document.querySelector('input[name="message"], textarea[name="message"]').value.includes("arche")`), `${tag} contact: what was typed is kept`);
  await b.tick('input[name="consent"]');
  await b.click('.contact-form button[type="submit"]');
  check(await b.wait("!!document.querySelector('[data-request-sent]')", 15000), `${tag} contact: the request is sent`);
  fromContact = await b.ev(`document.querySelector('[data-request-sent]').dataset.requestSent`);
  const waC = await b.ev(`document.querySelector('[data-wa-follow]')?.href ?? null`);
  check(!!waC && waC.startsWith("https://wa.me/") && decodeURIComponent(waC).includes(fromContact) && (await b.ev(`document.querySelector('[data-wa-follow]').target`)) === "_blank",
    `${tag} contact: "Suivre sur WhatsApp" carries the request number`);
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")) && (await b.ev(`document.querySelector('[data-wa-follow]').getBoundingClientRect().height`)) >= 44,
    `${tag} contact: the WhatsApp button fits and is a 44px target`);
  check(new RegExp(`^D-${year}-\\d{4}$`).test(fromContact), `${tag} contact: the visitor sees the request number (${fromContact})`);
  check(b.errors.length === 0, `${tag} contact: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
  b.close();
}

// ---- the 3D configurator
{
  const b = await open(w, h);
  await b.go(`${base}/fr/configurateur?s=round&w=70&h=70&f=oak&l=back`);
  await sleep(3000); // past MIN_OPEN_MS: a cold first submit would be told it worked (CON-51)
  // on a phone the 3D view stays stuck at the top: the button is tapped at the bottom of the screen
  // "ask the atelier" is the last of the panel's secondary actions since the studio redesign
  await b.click(".studio-actions > button:last-child", { block: "end" });
  check(await b.wait("!!document.querySelector('.studio-request input[name=name]')"), `${tag} studio: the request fields open under the mirror`);
  check(await b.ev(`document.activeElement?.name === "name"`), `${tag} studio: focus goes to the name`);
  await b.fill('.studio-request input[name="name"]', "Salma Benali");
  await b.fill('.studio-request input[name="phone"]', phone);
  await b.tick('.studio-request input[name="consent"]', { block: "end" });
  await screenRules(b, "studio request", ".studio-request");
  await b.click(".studio-request button[type=submit]", { block: "end" });
  check(await b.wait("!!document.querySelector('[data-request-sent]')", 15000), `${tag} studio: the design is sent`);
  fromStudio = await b.ev(`document.querySelector('[data-request-sent]').dataset.requestSent`);
  const waS = await b.ev(`document.querySelector('[data-wa-follow]')?.href ?? null`);
  check(!!waS && decodeURIComponent(waS).includes(fromStudio), `${tag} studio: "Suivre sur WhatsApp" carries the request number`);
  check(/^D-/.test(fromStudio) && fromStudio !== fromContact, `${tag} studio: it gets its own number (${fromStudio})`);
  check(b.errors.length === 0, `${tag} studio: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
  b.close();
}

// ---- the team answers
const b = await open(w, h);
await login(b, team.staff);
check((await b.url()) === "/admin", `${tag}: staff lands on Today`);
// Today lists the 8 oldest unanswered; older test requests may come first
// In CI this sometimes read a Today rendered before the request was there: reload a few times
// before calling it a failure, and say what Today showed if it still is.
const onToday = `!!document.querySelector('[data-today-request="${fromContact}"]') || +document.querySelector('[data-unanswered-card]')?.dataset.unansweredCard > 8`;
let waits = await b.ev(onToday);
for (let i = 0; i < 3 && !waits; i++) { await b.go(`${base}/admin`); waits = await b.ev(onToday); }
const shown = waits ? "" : await b.ev(`document.querySelector('[data-unanswered-card]')?.dataset.unansweredCard + " waiting, shown: " + [...document.querySelectorAll('[data-today-request]')].map((e) => e.dataset.todayRequest).join(" ")`);
check(waits, `${tag} today: the new request waits there (or behind 8 older ones)${waits ? "" : ` (looked for ${fromContact}; ${shown})`}`);
check(await b.ev(`+document.querySelector('[data-unanswered]')?.dataset.unanswered >= 2`), `${tag} nav: the Demandes badge counts unanswered requests`);
await screenRules(b, "today");

await b.go(`${base}/admin/requests`);
// a shared local database holds hundreds of requests, so the list is checked through this run's
// phone number, as the team would look
check(await b.wait("!!document.querySelector('[data-list]')"), `${tag} inbox: the list shows`);
await b.go(`${base}/admin/requests?q=${phone.replace(/ /g, "")}`);
check(await b.wait(`!!document.querySelector('[data-request="${fromContact}"]') && !!document.querySelector('[data-request="${fromStudio}"]')`), `${tag} inbox: both requests are listed`);
check(await b.ev(`!!document.querySelector('[data-request="${fromStudio}"] [data-duplicate]')`), `${tag} inbox: the second one from the same phone is flagged as a duplicate`);
await screenRules(b, "inbox");
// the Inbox searches as you type (ListToolbar): no Enter, the address changes after a short pause
await b.fill('[data-view-bar] input[type="search"]', phone.replace(/ /g, "").slice(0, 7));
await b.wait("location.search.includes('q=')");
check(await b.wait(`document.querySelectorAll('[data-request]').length === 2`), `${tag} inbox: searching the phone as typed (06…) finds the client's requests`);

// the configurator request: its design is there, drawn without 3D
await b.go(`${base}/admin/requests/${fromStudio}`);
check(await b.ev(`!!document.querySelector('.design-pic path') && document.body.innerText.includes('70 cm de diamètre')`), `${tag} request: the design is shown with its sizes`);
check(await b.ev(`!document.querySelector('canvas')`), `${tag} request: the admin loads no 3D`);
check(await b.ev(`document.querySelector('a[href*="/configurateur?"]')?.href.includes("s=round")`), `${tag} request: the design opens again in the configurator`);
await screenRules(b, "request");

// the contact request: WhatsApp, a call to note, a note, the status
await b.go(`${base}/admin/requests/${fromContact}`);
check(await b.ev(`document.querySelector('[data-reply-state]').dataset.replyState === "none"`), `${tag} request: it shows no reply yet`);
// the record's one primary (CON-66, CON-183): by the name at every width
const primary = '[data-record-header] [data-record-action="primary"][data-reply="whatsapp"]';
check(await b.ev(`!!document.querySelector('${primary}')?.offsetParent`), `${tag} request: "Répondre sur WhatsApp" is the one visible primary`);
// nothing (the phone's tab bar, say) lies over it
check(await b.ev(`(() => { const e = document.querySelector('${primary}'), r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`), `${tag} request: the primary can be tapped`);
check(await b.ev(`[...document.querySelectorAll('[data-reply]')].filter((e) => e.offsetParent).length === 1`), `${tag} request: no second reply button competes with it`);
check(await b.ev(`document.querySelectorAll('[data-record-header] [class*="bg-[var(--color-accent)]"]').length === 1`), `${tag} request: one solid button in the header`);
// the first screen holds the request and its next step: the client's own words show without scrolling
check(await b.ev(`(() => { const m = document.querySelector('[data-event="received"] .message'); return !!m && m.getBoundingClientRect().top < innerHeight; })()`) || w < 640, `${tag} request: the client's message is on the first screen`);
const wa = await b.ev(`document.querySelector('${primary}').href`);
check(wa.startsWith("https://wa.me/2126") && decodeURIComponent(wa).includes(`Bonjour Salma`) && decodeURIComponent(wa).includes(fromContact), `${tag} request: WhatsApp opens on the client's number with the message written`);
// the e-mail sits in "Envoyer ▾" (on a phone, in the bar's "…"), the rest in "…"
await b.click(await sendButton(b));
check(await b.wait(`[...document.querySelectorAll('[role=menuitem]')].some((e) => /E-mail|e-mail/.test(e.textContent))`), `${tag} request: "Envoyer" offers the e-mail`);
await b.key("Escape");
await b.click('[data-record-header] button[aria-label="Plus d\'actions"]');
check(await b.wait(`[...document.querySelectorAll('[role=menuitem]')].some((e) => /Appeler/.test(e.textContent) && (e.closest('a') ?? e.querySelector('a') ?? e).getAttribute('href')?.startsWith('tel:+2126'))`), `${tag} request: "Appeler" in the menu dials the client`);
check(await b.ev(`["Noter un appel", "Faire un devis", "Prendre rendez-vous"].every((t) => [...document.querySelectorAll('[role=menuitem]')].some((e) => e.textContent.includes(t)))`), `${tag} request: the menu holds the call note, the quote and the visit`);
await screenRules(b, "request menu", "body");
await b.key("Escape");
check(await b.wait(`document.querySelector('[data-record-header] button[aria-label="Plus d\\'actions"]').getAttribute('aria-expanded') === 'false'`, 3000), `${tag} request: Escape closes the menu`);
// the real link would open WhatsApp; the test keeps the tap and stays here
await b.ev(`document.querySelectorAll('[data-reply="whatsapp"]').forEach((a) => { a.removeAttribute("target"); a.href = "#"; })`);
await b.click(primary);
check(await b.wait(`!!document.querySelector('[data-event="whatsapp"]')`), `${tag} request: the WhatsApp reply is in the history`);
check(await b.wait(`document.querySelector('[data-status]')?.dataset.status === "waiting"`), `${tag} request: answering moves it to "Attend le client"`);

await b.click("[data-log-call]");
check(await b.wait("!!document.querySelector('[data-call-form]')"), `${tag} call: the call form opens`);
await b.click('input[name="outcome"][value="call_back"]');
check(await b.wait(`!!document.querySelector('input[name="remind_at"]')?.value`), `${tag} call: "À rappeler" asks when, starting tomorrow 10:00`);
await b.fill('textarea[name="note"]', "Rappeler après 18 h");
await screenRules(b, "call form");
await b.click("[data-call-form] button.btn:not(.btn-quiet)");
check(await b.wait(`!!document.querySelector('[data-event="call"]')`), `${tag} call: the call and its note are in the history`);

await b.fill('[data-note-form] textarea', "Cliente vue au showroom samedi");
await b.click("[data-note-form] button");
check(await b.wait(`[...document.querySelectorAll('[data-event="note"]')].some(e => e.textContent.includes("showroom"))`), `${tag} note: the note is in the history`);
check(await b.wait(`document.querySelector('[data-note-form] textarea')?.value === ""`), `${tag} note: the field is empty again`);

// status and the person in charge save themselves, with Annuler (spec D7); no Save button is left
check(await b.ev(`!document.querySelector('[data-status-form]') && ![...document.querySelectorAll('[data-record-facts] button')].some((e) => /Enregistrer/.test(e.textContent))`), `${tag} status: no Save button in the facts`);
const statusField = '[data-record-facts] [data-inline-field]:first-child [data-inline-control]';
const option = (label) => `[...document.querySelectorAll('[role=option]')].find((e) => e.checkVisibility() && e.textContent.trim() === ${JSON.stringify(label)})`;
const toast = (s) => b.wait(`(document.querySelector('.adm-toasts')?.innerText ?? '').includes(${JSON.stringify(s)})`, 6000);
await b.click(statusField);
check(await b.wait(`!!${option("Devis envoyé")}`, 4000), `${tag} status: the list offers "Devis envoyé"`);
await b.ev(`${option("Devis envoyé")}.click()`);
check(await toast("Statut → Devis envoyé"), `${tag} status: saved at once, the toast says so`);
check(await b.wait(`document.querySelector('[data-status]')?.dataset.status === "quoted"`, 10000), `${tag} status: the badge follows`);
{
  // a second person sees it, and the history says who did it
  const other = await open(w, h);
  await login(other, team.manager);
  await other.go(`${base}/admin/requests/${fromContact}`);
  check(await other.ev(`document.querySelector('[data-status]')?.dataset.status === "quoted"`), `${tag} status: another session sees "Devis envoyé"`);
  check(await other.ev(`[...document.querySelectorAll('[data-event="status"]')].some((e) => e.textContent.includes("Devis envoyé"))`), `${tag} status: the history says who classed it`);
  other.close();
}

// the call back shows on Today
await b.go(`${base}/admin`);
check(await b.ev(`!document.querySelector('[data-callback="${fromContact}"]')`), `${tag} today: a quoted request no longer asks for a call back`);

// the client card: one card for both requests; block, then the next request is spam
await b.go(`${base}/admin/requests/${fromStudio}`);
await b.click('a[href^="/admin/clients/"]');
await b.wait("location.pathname.startsWith('/admin/clients/')");
check(await b.ev(`document.querySelectorAll('[data-section="requests"] .mini-list li').length`) === 2, `${tag} client: one card holds both requests`);
await b.ev(`document.querySelector('[data-client-form] select[name="kind"]').value = "pro"`);
await b.fill('[data-client-form] textarea[name="notes"]', "Architecte, Berkane");
await b.click("[data-client-form] button.btn");
check(await b.wait(`document.querySelector('[data-client-form] [role=status]')?.textContent.includes("enregistrée")`), `${tag} client: the card is saved`);
await screenRules(b, "client");
await b.click("[data-block]");
await b.click("[data-block-confirm]");
check(await b.wait(`!!document.querySelector('[data-unblock]')`), `${tag} client: blocked after a confirm`);
check(b.errors.length === 0, `${tag} team: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();

{
  const s = await open(w, h);
  await s.go(`${base}/fr/contact?pour=commande`);
  await sleep(3000); // past MIN_OPEN_MS, or the spam block never fills (CON-51)
  await s.fill('input[name="name"]', "Salma Benali");
  await s.fill('input[name="phone"]', phone);
  await s.fill('textarea[name="message"]', "Encore moi");
  await s.tick('input[name="consent"]');
  await s.click('.contact-form button[type="submit"]');
  const n = (await s.wait("!!document.querySelector('[data-request-sent]')", 15000)) && await s.ev(`document.querySelector('[data-request-sent]').dataset.requestSent`);
  s.close();
  const m = await open(w, h);
  await login(m, team.staff);
  await m.go(`${base}/admin/requests?tab=spam`);
  check(!!n && await m.wait(`!!document.querySelector('[data-request="${n}"]')`, 10000), `${tag} spam: a blocked client's request lands in Indésirables`);
  await m.go(`${base}/admin`);
  check(!(await m.ev(`!!document.querySelector('[data-today-request="${n}"]')`)), `${tag} spam: and never on Today`);
  m.close();
}

process.exit(done() ? 1 : 0);
