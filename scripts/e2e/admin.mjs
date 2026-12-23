// Phase 1 admin, with real clicks and typing, against a local build:
//   npm run db:seed-users && node scripts/e2e/admin.mjs http://localhost:3112 1440 900
import { readFileSync } from "node:fs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();
const tag = `${w}px`;

const login = async (b, email, password) => {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', email);
  await b.fill('input[name="password"]', password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login') || !!document.querySelector('[role=alert]')?.textContent.trim()");
};

/** the design rules every admin screen must keep */
const screenRules = async (b, name) => {
  check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${name}: no sideways scroll`);
  // the shell clips overflow, so a too-wide page doesn't scroll: it hides. Every block must end on screen.
  const out = await b.ev(`[...document.querySelectorAll('[data-page] > *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + (e.id ? '#' + e.id : ''))`);
  check(out.length === 0, `${tag} ${name}: nothing sticks out past the screen (${out.join(", ")})`);
  // the page's controls at every size; the navigation on phone only (44 px is the touch rule,
  // the desk sidebar's denser rows are mouse targets)
  const sel = `:is(main, [role=main]) :is(button, a.btn, input:not([type=hidden]), select)${w < 768 ? ", nav a, nav button" : ""}`;
  const small = await b.ev(`[...document.querySelectorAll('${sel}')]
    .filter((e) => e.offsetParent && e.getBoundingClientRect().height < (innerWidth < 768 ? 44 : 32))
    .map((e) => (e.textContent || e.name || e.tagName).trim().slice(0, 30))`);
  check(small.length === 0, `${tag} ${name}: every control is big enough (${small.join(", ")})`);
};

// logged out
{
  const b = await open(w, h);
  await b.go(`${base}/admin/settings`);
  check((await b.url()).startsWith("/admin/login"), `${tag}: logged-out visitor is sent to login`);
  await login(b, team.staff.email, "wrong-password-123");
  check(await b.wait("document.querySelector('[role=alert]')?.textContent.includes('incorrect')"), `${tag}: wrong password shows an error`);
  await screenRules(b, "login");
  b.close();
}

// staff
{
  const b = await open(w, h);
  await login(b, team.staff.email, team.staff.password);
  check((await b.url()) === "/admin", `${tag}: staff lands on Today`);
  check(!(await b.ev("[...document.querySelectorAll('nav a')].some(a=>a.textContent.includes('Réglages'))")), `${tag}: staff has no Réglages link`);
  await b.go(`${base}/admin/settings`);
  check((await b.url()).startsWith("/admin?refuse=1"), `${tag}: staff is refused Réglages`);
  check(await b.ev("document.querySelector('[role=alert]')?.textContent.includes('Votre rôle n’ouvre pas cette page')"), `${tag}: staff is told why`);
  check(b.errors.length === 0, `${tag}: staff, no console errors (${b.errors.slice(0, 2).join(" | ")})`);
  b.close();
}

// manager: two-step login, then no company or team settings
{
  const m = await open(w, h);
  await login(m, team.manager.email, team.manager.password);
  check((await m.url()) === "/admin/mfa", `${tag}: manager is asked for the code`);
  await m.fill('input[name="code"]', await freshCode(team.manager.totpSecret));
  await m.click("[data-verify]");
  check(await m.wait("location.pathname === '/admin'"), `${tag}: manager is in after the code`);
  await m.go(`${base}/admin/settings/users`);
  check((await m.url()).startsWith("/admin?refuse=1"), `${tag}: manager is refused the team page`);
  check(m.errors.length === 0, `${tag}: manager, no console errors (${m.errors.slice(0, 2).join(" | ")})`);
  m.close();
}

// owner
const b = await open(w, h);
await login(b, team.owner.email, team.owner.password);
check((await b.url()) === "/admin/mfa", `${tag}: owner is asked for the code`);
await b.go(`${base}/admin/settings`);
check((await b.url()) === "/admin/mfa", `${tag}: no page opens before the code`);
await b.fill('input[name="code"]', "000000");
await b.click("[data-verify]");
check(await b.wait("document.querySelector('[role=alert]')?.textContent.includes('Code incorrect')"), `${tag}: a wrong code is refused`);
await b.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
await b.click("[data-verify]");
check(await b.wait("location.pathname === '/admin'"), `${tag}: correct code opens the admin`);
await screenRules(b, "today");

// facts: save, the public site follows, a stale tab is refused, bad input is kept
await b.go(`${base}/admin/settings`);
await screenRules(b, "settings");
const original = await b.ev(`document.querySelector('textarea[name="phones"]').value`);
await b.fill('textarea[name="phones"]', "07 13 52 06 15\n06 11 22 33 44");
await b.click("[data-save]");
check(await b.wait("document.querySelector('[data-page] [role=status]')?.textContent.includes('Enregistré')"), `${tag}: facts saved`);
check((await b.ev(`document.querySelector('textarea[name="phones"]').value`)).includes("06 11 22 33 44"), `${tag}: the form shows what was saved`);
{
  const site = await open(w, h);
  await site.go(`${base}/fr/contact?pour=commande`);
  check(await site.wait("document.body.innerText.includes('+212 611-223344')", 15000), `${tag}: the public contact page shows the new phone without a redeploy`);
  site.close();
}
{
  const other = await open(w, h);
  await b.send("Network.enable");
  await other.send("Network.enable");
  await other.send("Network.setCookies", { cookies: (await b.send("Network.getAllCookies")).cookies });
  await other.go(`${base}/admin/settings`);
  await b.fill('textarea[name="phones"]', original);
  await b.click("[data-save]");
  await b.wait("document.querySelector('[data-page] [role=status]')?.textContent.includes('Enregistré')");
  await other.fill('input[name="city"]', "Oujda");
  await other.click("[data-save]");
  check(await other.wait("document.querySelector('[role=alert]')?.textContent.includes('Modifié entre-temps')"), `${tag}: a stale tab is told someone changed it`);
  other.close();
}
await b.go(`${base}/admin/settings`);
await b.fill('input[name="email"]', "pas-un-email");
await b.click("[data-save]");
check(await b.wait("document.body.innerText.includes('Adresse e-mail invalide')"), `${tag}: invalid email is refused with a message`);
check((await b.ev(`document.querySelector('input[name=email]').value`)) === "pas-un-email", `${tag}: what was typed stays in the field`);
check((await b.ev(`document.querySelector('input[name=email]').getAttribute('aria-invalid')`)) === "true", `${tag}: the field is marked invalid`);

// hours: the preview follows the editor
await b.go(`${base}/admin/settings`);
for (let i = 0; i < 5 && !(await b.ev("!!document.querySelector('[data-day=fri] .range')")); i++) await b.click('[data-add-range="fri"]');
check(await b.wait("document.querySelector('[data-preview]')?.textContent.includes('Vendredi : 10h30 – 13h')"), `${tag}: opening Friday shows in the preview`);

// map (CON-172): pasting the Google Maps link sets the spot; nobody types a latitude (not saved)
await b.ev("document.querySelectorAll('[data-maps-url]').forEach((e) => e.closest('details').open = true)");
await b.fill("[data-maps-url]", "https://www.google.com/maps/place/Interya/@34.69,-1.95,15z/data=!3m5!8m2!3d34.6811!4d-1.9322");
check(await b.wait("document.querySelector('input[name=lat]').value === '34.6811' && document.querySelector('input[name=lng]').value === '-1.9322'"), `${tag}: the Google Maps link fills the spot`);
check(await b.ev("document.querySelector('[data-spot]').textContent.includes('34,6811') && document.querySelector('input[name=lat]').closest('details').open === false"), `${tag}: the spot reads in words, the numbers stay folded under Avancé`);

// team: invite, the link works, cut access, restore
await b.go(`${base}/admin/settings/users`);
await screenRules(b, "team");
const newcomer = { name: `Test ${w}`, email: `invite-${w}-${Date.now()}@interya.test`, password: "nouveau-mot-de-passe-2026" };
await b.fill('input[name="name"]', newcomer.name);
await b.fill('input[name="email"]', newcomer.email);
await b.click("[data-invite]");
check(await b.wait("!!document.querySelector('[data-invite-link]')?.value.includes('/admin/auth/confirm?token_hash=')"), `${tag}: invite gives a link`);
const first = await b.ev("document.querySelector('[data-invite-link]').value");
// the link was lost or is older than 24 h: inviting the same person again gives a new one (CON-324)
await b.go(`${base}/admin/settings/users`);
await b.fill('input[name="name"]', newcomer.name);
await b.fill('input[name="email"]', newcomer.email);
await b.click("[data-invite]");
check(await b.wait("!!document.querySelector('[data-invite-link]')", 15000), `${tag}: the same person can be invited again before they sign in`);
const link = await b.ev("document.querySelector('[data-invite-link]').value");
check(link !== first, `${tag}: with a new link`);
{
  // WhatsApp opens a link itself to draw its preview: that must not use the invitation up (CON-324)
  const preview = await fetch(link, { redirect: "manual", headers: { "user-agent": "WhatsApp/2.23.20.0" } });
  check(preview.status === 200 && !preview.headers.get("set-cookie")?.includes("auth-token"), `${tag}: a link preview opens no session`);
  const n = await open(w, h);
  await n.go(link);
  check(await n.wait("!!document.querySelector('[data-open-link]')"), `${tag}: the invite link shows its button after a preview`);
  await screenRules(n, "invite link");
  await n.click("[data-open-link]");
  check(await n.wait("location.pathname === '/admin/password'"), `${tag}: the button opens the password page`);
  await n.fill('input[name="password"]', "court");
  await n.fill('input[name="again"]', "court");
  await n.click("[data-password]");
  check(await n.wait("document.querySelector('[role=alert]')?.textContent.includes('12 caractères')"), `${tag}: a short password is refused`);
  await n.fill('input[name="password"]', newcomer.password);
  await n.fill('input[name="again"]', newcomer.password);
  await n.click("[data-password]");
  check(await n.wait("location.pathname === '/admin'"), `${tag}: the newcomer is in after choosing a password`);
  // scripts off: the tap of someone faster than the page, sent by the browser itself
  const used = await open(w, h);
  await used.send("Emulation.setScriptExecutionDisabled", { value: true });
  await used.go(link);
  await used.click("[data-open-link]");
  // the used link is checked by the server, then redirected: slower on a busy runner (CON-281)
  check(await used.wait("location.pathname === '/admin/login' && location.search === '?link=expired'", 15000), `${tag}: an invite link works once, and its button works before the scripts load (${await used.url()})`);
  used.close();

  await b.go(`${base}/admin/settings/users`);
  // the confirm step is client-side: retry the first click until the page has hydrated
  for (let i = 0; i < 5 && !(await b.ev(`!!document.querySelector('[data-cut-confirm="${newcomer.email}"]')`)); i++) await b.click(`[data-cut="${newcomer.email}"]`);
  await b.click(`[data-cut-confirm="${newcomer.email}"]`);
  check(await b.wait(`document.body.innerText.includes('Accès coupé pour ${newcomer.name}')`), `${tag}: access cut after confirming`);
  await n.go(`${base}/admin`);
  check((await n.url()).startsWith("/admin/login"), `${tag}: the cut person is out at once`);
  await login(n, newcomer.email, newcomer.password);
  check(await n.wait("document.querySelector('[role=alert]')?.textContent.includes('accès a été coupé')"), `${tag}: and can't log back in`);
  n.close();
}
await b.go(`${base}/admin/settings/services`);
await screenRules(b, "services");
check(await b.ev("document.querySelector('[data-service=supabase]')?.dataset.on === 'true'"), `${tag}: services page shows the database on`);
check(b.errors.length === 0, `${tag}: owner, no console errors (${b.errors.slice(0, 2).join(" | ")})`);
b.close();

await sleep(100);
process.exit(done() ? 1 : 0);
