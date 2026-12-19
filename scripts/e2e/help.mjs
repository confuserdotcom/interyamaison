// CON-310: the help. Against a local build with a local database:
//   npm run e2e:help   (or: npm run db:seed-users && node scripts/e2e/help.mjs http://localhost:3112 1440 900)
// The "?" button in the top bar opens the panel on the articles for the page you are on; on a desk
// it sits beside the page, which stays usable. A search finds an article; an article's steps link to
// their pages, and the panel stays open on a desk. Ctrl K finds help too and opens it in the panel.
// The Aide page lists every article by topic; an article has its own page. A role that cannot do
// something does not see its article. English throughout. Every control is big enough to tap.
import { readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const desk = w >= 640;
const shots = process.env.SHOTS ?? "/tmp";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

async function signIn(who) {
  const m = await open(w, h);
  await m.go(`${base}/admin/login`);
  await m.fill('input[name="email"]', who.email);
  await m.fill('input[name="password"]', who.password);
  await m.click("[data-login]");
  await m.wait("!location.pathname.startsWith('/admin/login')");
  // the two-step code is asked on the first page that needs it, not always right after the password
  await m.go(`${base}/admin/orders`);
  await m.wait("!!document.querySelector('input[name=code], [data-help-button]')", 15000);
  if (await m.ev("!!document.querySelector('input[name=code]')")) {
    await m.fill('input[name="code"]', await freshCode(who.totpSecret));
    await m.click("[data-verify]");
    await m.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
  }
  return m;
}

const panel = "document.querySelector('[data-help-panel]')";
const shown = `!!${panel}?.checkVisibility()`;
const screen = async (m, name, scope = "[data-help-panel]") => {
  check(!(await m.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  const small = await m.ev(`[...document.querySelectorAll(${JSON.stringify(scope)})].flatMap((s) => [...s.querySelectorAll("button, a, input:not([type=hidden])")])
    .filter((e) => e.checkVisibility()).filter((e) => e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32))
    .map((e) => (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 30) + " " + Math.round(e.getBoundingClientRect().height) + "px")`);
  check(small.length === 0, `${tag} ${name}: every control is big enough to tap (${small.join(", ")})`);
};

const m = await signIn(team.manager);
try {
  // the panel opens on this page's articles, the search ready
  await m.go(`${base}/admin/orders`);
  await m.wait("!!document.querySelector('[data-help-button]')", 15000);
  await m.click("[data-help-button]");
  check(await m.wait(shown, 8000), `${tag} the "?" button opens the help`);
  check(await m.wait("document.activeElement?.matches('[data-help-search]')", 3000), `${tag} with the cursor in its search`);
  const here = await m.ev("[...document.querySelectorAll('[data-help-here] [data-help-open]')].map((b) => b.dataset.helpOpen)");
  check(["fabriquer", "encaisser", "facturer"].every((x) => here.includes(x)), `${tag} on Orders it offers the articles about orders first (${here.join(", ")})`);
  if (desk) check(await m.ev(`!${panel}.matches(':modal')`), `${tag} on a desk it sits beside the page, which stays usable`);
  await screen(m, "help panel");
  await m.shot(`${shots}/con-310-panel-${w}.png`);

  // a search, then an article
  await m.fill("[data-help-search]", "facture");
  check(await m.wait("document.querySelector('[data-help-results] [data-help-open]')?.dataset.helpOpen === 'facturer'", 3000), `${tag} "facture" finds the invoice article first`);
  await m.fill("[data-help-search]", "zzzz");
  check(await m.wait("!!document.querySelector('[data-help-none]')", 3000), `${tag} a search that finds nothing says so`);
  await m.fill("[data-help-search]", "livraison");
  await m.click("[data-help-results] [data-help-open=livrer]");
  check(await m.wait("!!document.querySelector('[data-help-panel] [data-help-article=livrer]')", 3000), `${tag} an article opens in the panel`);
  check(await m.ev("document.querySelectorAll('[data-help-panel] [data-help-step]').length") >= 3, `${tag} with its numbered steps`);
  check(await m.wait("document.activeElement?.matches('[data-help-back]')", 3000), `${tag} the cursor goes to its back button`);
  await screen(m, "help article");
  await m.shot(`${shots}/con-310-article-${w}.png`);
  await m.click("[data-help-panel] [data-help-go]");
  check(await m.wait("location.pathname === '/admin/deliveries'", 8000), `${tag} "Y aller" opens the step's page`);
  if (desk) check(await m.wait(shown, 3000) && await m.ev("!!document.querySelector('[data-help-panel] [data-help-article=livrer]')"), `${tag} and the article stays open beside it`);
  else check(await m.wait(`!${shown}`, 3000), `${tag} on a phone the panel steps aside to show the page`);
  if (desk) {
    await m.click("[data-help-back]");
    check(await m.wait("!!document.querySelector('[data-help-home]')", 3000), `${tag} back goes to the list`);
    await m.key("Escape");
    check(await m.wait(`!${shown}`, 3000), `${tag} Escape closes the help`);
    check(await m.wait("document.activeElement?.matches('[data-help-button]')", 3000), `${tag} and the cursor goes back to the "?" button`);
  }

  // Ctrl K finds help too
  await m.go(`${base}/admin`);
  await m.wait("!!document.querySelector('[data-help-button]')", 15000);
  // Cmd or Ctrl: the palette takes either
  await m.key("k", { meta: true });
  if (!(await m.wait("!!document.querySelector('[data-palette-input]')", 1500))) await m.click("[data-search-open]");
  await m.wait("!!document.querySelector('[data-palette-input]')", 5000);
  await m.fill("[data-palette-input]", "remboursement");
  check(await m.wait("!!document.querySelector('[role=option][data-value=\"#help:annuler-commande\"]')", 8000), `${tag} Ctrl K offers the help article for "remboursement"`);
  await m.click('[role=option][data-value="#help:annuler-commande"]');
  check(await m.wait(`${shown} && !!document.querySelector('[data-help-panel] [data-help-article=annuler-commande]')`, 8000), `${tag} and opens it in the help panel`);
  await m.key("Escape");

  // the Aide page and an article's own page
  await m.go(`${base}/admin/aide`);
  check(await m.wait("document.querySelectorAll('[data-help-topic]').length >= 6", 15000), `${tag} the Aide page lists the articles by topic`);
  check(await m.ev("!!document.querySelector('[data-help-link=inviter]')") === false, `${tag} the manager does not see how to invite (the owner's job)`);
  await screen(m, "aide page", "[data-page]");
  await m.shot(`${shots}/con-310-aide-${w}.png`, { full: true });
  await m.click("[data-help-link=facturer]");
  check(await m.wait("location.pathname === '/admin/aide/facturer' && !!document.querySelector('[data-page] [data-help-article=facturer]')", 15000), `${tag} an article has its own page`);
  check(await m.ev("!!document.querySelector('[data-help-more]')"), `${tag} with the others of its topic`);
  await screen(m, "article page", "[data-page]");

  // English
  await m.ev("document.cookie = 'adm-lang=en; path=/'");
  await m.go(`${base}/admin/orders`);
  await m.wait("!!document.querySelector('[data-help-button]')", 15000);
  await m.click("[data-help-button]");
  await m.wait(shown, 8000);
  const words = await m.ev(`${panel}.innerText`);
  check(/On this page/.test(words) && /Take the deposit and the balance/.test(words) && !/Sur cette page|Encaisser l'acompte et le solde/.test(words), `${tag} the help reads in English`);
  await m.shot(`${shots}/con-310-en-${w}.png`);
} finally {
  await m.ev("document.cookie = 'adm-lang=; path=/; max-age=0'").catch(() => {});
  m.close();
}

// a role sees only what it may do: the workshop has no article on inviting, and its page is not there
const s = await signIn(team.staff);
try {
  await s.go(`${base}/admin/aide/inviter`);
  await sleep(500);
  check(await s.ev("!document.querySelector('[data-help-article=inviter]')"), `${tag} staff cannot open the article on inviting`);
  await s.go(`${base}/admin/aide`);
  await s.wait("!!document.querySelector('[data-help-topic]')", 15000);
  check(await s.ev("!document.querySelector('[data-help-link=inviter]') && !!document.querySelector('[data-help-link=fabriquer]')"), `${tag} staff see the workshop's articles, not the owner's`);
} finally {
  s.close();
}

process.exit(done() ? 1 : 0);
