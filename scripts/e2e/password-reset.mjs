// "Mot de passe oublié", from the link Supabase's standard e-mail carries to signing in with the new
// password (CON-459). The local e-mail template carries another link, so its own tests stayed green
// while the live one led to the home page. The browser that opens the link has never seen the site:
// people ask on the computer and read the e-mail on the phone.
//   npm run db:seed-users && node scripts/e2e/password-reset.mjs http://localhost:3112 1440 900
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { findUser } from "../db/find-user.mjs";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open, sleep } from "./browser.mjs";
import { freshCode } from "./login.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(base ?? "")) throw new Error("the password reset test runs against a local server only");
const w = Number(W), h = Number(H), tag = `${w}px`;
const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

const link = async (email) => {
  const { data, error } = await svc.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: `${base}/admin/auth/reset` } });
  if (error) throw error;
  return data.properties.action_link;
};
const choose = async (b, password, again = password) => {
  await b.fill('input[name="password"]', password);
  await b.fill('input[name="again"]', again);
  await b.click("[data-password]");
};

// manager has a 6-digit code, staff has none
for (const who of ["manager", "staff"]) {
  const { email, password, totpSecret } = team[who];
  const fresh = `nouveau-${who}-${Date.now()}`;
  const user = await findUser(svc, email);
  try {
    const url = await link(email);
    const b = await open(w, h);
    await b.go(url);
    if (totpSecret) {
      check(await b.wait("location.pathname === '/admin/mfa' && !!document.querySelector('input[name=code]')", 15000), `${tag} ${who}: the link asks for the 6-digit code`);
      await b.fill('input[name="code"]', await freshCode(totpSecret));
      await b.click("[data-verify]");
    }
    check(await b.wait("location.pathname === '/admin/password' && !!document.querySelector('[data-password]')", 15000), `${tag} ${who}: the link leads to the new password page (${await b.url()})`);
    check(!(await b.ev("location.href.includes('access_token')")), `${tag} ${who}: no session left in the address`);
    check(!(await b.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} ${who}: no sideways scroll`);
    await choose(b, fresh, `${fresh}x`);
    check(await b.wait("document.querySelector('[role=alert]')?.textContent.includes('identiques')"), `${tag} ${who}: two different passwords are refused`);
    await choose(b, password);
    check(await b.wait("document.querySelector('[role=alert]')?.textContent.includes('déjà votre mot de passe')"), `${tag} ${who}: the current password is refused, with the reason`);
    await choose(b, fresh);
    check(await b.wait("location.pathname === '/admin'", 15000), `${tag} ${who}: the new password is saved and opens the admin (${await b.url()})`);
    check(b.errors.length === 0, `${tag} ${who}: no console errors (${b.errors.slice(0, 2).join(" | ")})`);
    b.close();

    const n = await open(w, h);
    await n.go(`${base}/admin/login`);
    await n.fill('input[name="email"]', email);
    await n.fill('input[name="password"]', fresh);
    await n.click("[data-login]");
    check(await n.wait(`location.pathname === '${totpSecret ? "/admin/mfa" : "/admin"}'`, 15000), `${tag} ${who}: the new password signs in`);
    n.close();

    const used = await open(w, h);
    await used.go(url);
    check(await used.wait("location.pathname === '/admin/login' && location.search === '?link=expired' && !!document.querySelector('[role=alert]')", 15000), `${tag} ${who}: a link that was already used says so`);
    used.close();
  } finally {
    const { error } = await svc.auth.admin.updateUserById(user.id, { password });
    check(!error, `${tag} ${who}: the seeded password is put back`);
  }
}

// a session someone made up opens nothing
const f = await open(w, h);
await f.go(`${base}/admin/auth/reset#access_token=a.b.c&refresh_token=d&type=recovery`);
check(await f.wait("location.pathname === '/admin/login' && location.search === '?link=expired'", 15000), `${tag}: a made-up session is refused`);
await f.go(`${base}/admin/password`);
check((await f.url()).startsWith("/admin/login"), `${tag}: the password page stays closed without a session`);
f.close();
await sleep(100); process.exit(done());
