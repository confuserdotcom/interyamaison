// CON-312: the owner resets the 6-digit code of someone who lost their phone. Against a local build
// with a local database:
//   npm run e2e:code-reset   (or: npm run db:seed-users && node scripts/e2e/code-reset.mjs http://localhost:3112 1440 900)
// The test makes a throwaway accountant with a code of its own (never one of the shared test logins,
// which other sessions and scripts sign in with), and removes it at the end. In Réglages › Équipe
// the owner sees "Réinitialiser le code" for that person and not for themself, confirms it, and the
// person shows "Code à créer". The code is gone and the history says who removed it. The person signs
// in with their password, is asked to set up a new code, does it, and gets in.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseStatus } from "../db/local-status.mjs";
import { checker, open } from "./browser.mjs";
import { freshCode } from "./login.mjs";
import { totp } from "./totp.mjs";

const [base, W = "1440", H = "900"] = process.argv.slice(2);
const w = Number(W), h = Number(H);
const tag = `${w}px`;
const shots = process.env.SHOTS ?? "/tmp";
const team = JSON.parse(readFileSync(new URL("../db/.seed-state.json", import.meta.url), "utf8"));
const { check, done } = checker();

// the local database only: this script writes a login and removes it again
const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(st.API_URL ?? "")) throw new Error("code-reset e2e runs against the local database only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);

// the throwaway teammate, with a verified code
const email = `e2e-code-${randomBytes(4).toString("hex")}@interya.test`;
const password = randomBytes(12).toString("base64url");
const name = `Test Code ${w}`;
const { data: made, error: me } = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
if (me) throw new Error(`create login: ${me.message}`);
const id = made.user.id;

async function cleanup() {
  await svc.from("profiles").delete().eq("id", id);
  await svc.auth.admin.deleteUser(id);
}

async function signIn(b, who) {
  await b.go(`${base}/admin/login`);
  await b.fill('input[name="email"]', who.email);
  await b.fill('input[name="password"]', who.password);
  await b.click("[data-login]");
  await b.wait("!location.pathname.startsWith('/admin/login')", 15000);
}

const row = `document.querySelector('[data-person=${JSON.stringify(email)}]')`;
let owner, person;
try {
  const { error: pe } = await svc.from("profiles").insert({ id, full_name: name, role: "accountant" });
  if (pe) throw new Error(`profile: ${pe.message}`);
  const c = createClient(st.API_URL, st.ANON_KEY, opts);
  const { error: se } = await c.auth.signInWithPassword({ email, password });
  if (se) throw new Error(`sign in: ${se.message}`);
  const { data: en, error: ee } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "e2e" });
  if (ee) throw new Error(`enroll: ${ee.message}`);
  const { error: ve } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
  if (ve) throw new Error(`verify: ${ve.message}`);

  // the owner, with their own code, opens the team
  owner = await open(w, h);
  await signIn(owner, team.owner);
  await owner.go(`${base}/admin/settings/users`);
  if ((await owner.url()).startsWith("/admin/mfa")) {
    await owner.fill('input[name="code"]', await freshCode(team.owner.totpSecret));
    await owner.click("[data-verify]");
    await owner.wait("!location.pathname.startsWith('/admin/mfa')", 15000);
    await owner.go(`${base}/admin/settings/users`);
  }
  await owner.wait(`!!${row}`, 15000);
  check(await owner.ev(`!!${row}.querySelector('[data-reset-code]')`), `${tag} the owner sees "Réinitialiser le code" for a teammate with a code`);
  check(await owner.ev(`!document.querySelector('[data-person=${JSON.stringify(team.owner.email)}] [data-reset-code]')`), `${tag} and not for themself`);
  const height = await owner.ev(`${row}.querySelector('[data-reset-code]').getBoundingClientRect().height`);
  check(height >= (w < 768 ? 44 : 32), `${tag} the button is big enough to tap (${Math.round(height)}px)`);
  check(!(await owner.ev("document.documentElement.scrollWidth > innerWidth")), `${tag} no sideways scroll`);

  // asked first, then done
  await owner.click(`[data-reset-code=${JSON.stringify(email)}]`);
  check(await owner.wait(`!!document.querySelector('[data-reset-confirm=${JSON.stringify(email)}]')?.checkVisibility()`, 5000), `${tag} it asks before resetting`);
  const said = await owner.ev("document.querySelector('[role=alertdialog]')?.textContent ?? ''");
  check(/prochaine connexion/.test(said) && /volé/.test(said), `${tag} and says what happens next, and what to do if the phone was stolen`);
  await owner.shot(`${shots}/con-312-confirm-${w}.png`);
  await owner.click(`[data-reset-confirm=${JSON.stringify(email)}]`);
  check(await owner.wait(`!!document.querySelector('[data-code-missing=${JSON.stringify(email)}]')`, 15000), `${tag} the person now shows "Code à créer"`);
  check(await owner.ev(`!${row}.querySelector('[data-reset-code]')`), `${tag} and the reset button is gone`);
  check(await owner.wait("document.body.innerText.includes('Code réinitialisé pour')", 5000), `${tag} a message in view says it is done`);
  await owner.shot(`${shots}/con-312-done-${w}.png`);

  const { data: left } = await svc.auth.admin.mfa.listFactors({ userId: id });
  check((left?.factors ?? []).length === 0, `${tag} the old code is gone`);
  const { data: hist } = await svc.from("activity").select("actor, action").eq("table_name", "auth.mfa_factors").eq("row_id", id);
  check((hist ?? []).length === 1 && hist[0].action === "delete" && !!hist[0].actor, `${tag} the history says who removed it`);

  // the person signs in with their password and is asked for a new code
  person = await open(w, h);
  await signIn(person, { email, password });
  await person.go(`${base}/admin/invoices`);
  check(await person.wait("location.pathname === '/admin/mfa/setup'", 15000), `${tag} at their next sign-in they are asked to set up a new code`);
  await person.wait("!!document.querySelector('[data-secret]')?.textContent.trim()", 15000);
  const secret = (await person.ev("document.querySelector('[data-secret]').textContent")).replace(/\s/g, "");
  await person.fill('input[name="code"]', await freshCode(secret));
  await person.click("[data-verify]");
  check(await person.wait("!location.pathname.startsWith('/admin/mfa')", 15000), `${tag} with the new code they get in`);

  await owner.go(`${base}/admin/settings/users`);
  await owner.wait(`!!${row}`, 15000);
  check(await owner.ev(`!document.querySelector('[data-code-missing=${JSON.stringify(email)}]') && !!${row}.querySelector('[data-reset-code]')`), `${tag} and the owner sees their code is set up again`);
} finally {
  owner?.close();
  person?.close();
  await cleanup();
}

process.exit(done() ? 1 : 0);
