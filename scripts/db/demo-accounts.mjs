// Accounts for a hosted DEMO project (never the live one): an owner with the two-step login enrolled,
// and a workshop account that signs in with a password only, for showing the panel without a phone.
// Reads the project from the environment and writes the logins (and the owner's TOTP secret) to OUT,
// a file outside the repository. Prints no key and no password.
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... OUT=/path/demo-logins.json \
//   node scripts/db/demo-accounts.mjs
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../e2e/totp.mjs";

const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service, OUT: out } = process.env;
if (!url || !anon || !service || !out) throw new Error("SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and OUT are required");
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error("a hosted Supabase project is expected");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(url, service, opts);
const pw = () => randomBytes(9).toString("base64url");
const PEOPLE = [
  { key: "owner", email: "proprietaire@interya.demo", name: "Propriétaire (démo)", role: "owner", mfa: true },
  { key: "staff", email: "atelier@interya.demo", name: "Atelier (démo)", role: "staff", mfa: false },
];

// Every call below returns an error in the result instead of throwing, so each one is
// checked: a failure must stop the script here, not leave a half-built team and exit 0.
const { data: list, error: le } = await svc.auth.admin.listUsers({ perPage: 1000 });
if (le) throw le;
const result = {};
for (const p of PEOPLE) {
  const password = pw();
  let user = list.users.find((u) => u.email === p.email);
  if (!user) {
    const { data: created, error: ce } = await svc.auth.admin.createUser({ email: p.email, password, email_confirm: true });
    if (ce) throw new Error(`${p.key}: create: ${ce.message}`);
    user = created.user;
    if (!user) throw new Error(`${p.key}: createUser returned no user`);
  } else {
    const { error: ue } = await svc.auth.admin.updateUserById(user.id, { password });
    if (ue) throw new Error(`${p.key}: update: ${ue.message}`);
  }
  const { error: pe } = await svc.from("profiles").upsert({ id: user.id, full_name: p.name, role: p.role, active: true });
  if (pe) throw pe;
  const entry = { email: p.email, password, role: p.role };
  if (p.mfa) {
    const c = createClient(url, anon, opts);
    const { error: se } = await c.auth.signInWithPassword({ email: p.email, password });
    if (se) throw se;
    const { data: factors, error: fe } = await c.auth.mfa.listFactors();
    if (fe) throw new Error(`${p.key}: list factors: ${fe.message}`);
    for (const f of factors?.all ?? []) await svc.auth.admin.mfa.deleteFactor({ userId: user.id, id: f.id });
    const { data: en, error: ee } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "demo" });
    if (ee) throw ee;
    const { error: ve } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
    if (ve) throw ve;
    Object.assign(entry, { totpSecret: en.totp.secret, otpauth: en.totp.uri, qrSvg: en.totp.qr_code });
  }
  result[p.key] = entry;
}
writeFileSync(out, JSON.stringify(result, null, 2), { mode: 0o600 });
console.log(`demo accounts ready: ${PEOPLE.map((p) => `${p.email} (${p.role})`).join(", ")}`);
