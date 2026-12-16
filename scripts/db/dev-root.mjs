// A local dev account with every right: root@interya.local / rootrootroot, owner role,
// two-step login enrolled (secret written to scripts/db/.dev-root.json, gitignored).
// Refuses to run against anything but the local Supabase.
// The two-step factor is kept while it still works, in a file every worktree shares (like
// seed-users.mjs): replacing it signed out every other session testing as that root (CON-243).
// A session can still have a root of its own: DEV_ROOT=con-123 node scripts/db/dev-root.mjs makes
// root-con-123@interya.local and .dev-root-con-123.json; login.mjs reads the same variable (CON-123).
import { supabaseStatus } from "./local-status.mjs";
import { devRootId } from "./dev-root-id.mjs";
import { sharedFile } from "./shared-file.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../e2e/totp.mjs";

const st = await supabaseStatus();
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const id = devRootId(process.env.DEV_ROOT);
const ROOT = { email: id.email, password: "rootrootroot", name: process.env.DEV_ROOT ? `Root (dev, ${process.env.DEV_ROOT})` : "Root (dev)" };

// Every call below returns an error in the result instead of throwing, so each one is checked:
// a failure must stop the script here, not leave a half-built account and exit 0.
const { data: list, error: le } = await svc.auth.admin.listUsers({ perPage: 1000 });
if (le) throw le;
let user = list.users.find((x) => x.email === ROOT.email);
if (!user) {
  const { data: created, error: ce } = await svc.auth.admin.createUser({ email: ROOT.email, password: ROOT.password, email_confirm: true });
  if (ce) throw ce;
  user = created.user;
}
else {
  // set the password only when it no longer works: changing it signs the root out everywhere,
  // which broke every other session testing as this root (CON-243)
  const probe = createClient(st.API_URL, st.ANON_KEY, opts);
  const { error: be } = await probe.auth.signInWithPassword({ email: ROOT.email, password: ROOT.password });
  if (be) {
    const { error: ue } = await svc.auth.admin.updateUserById(user.id, { password: ROOT.password });
    if (ue) throw ue;
  }
}
if (!user) throw new Error("Supabase returned no user");
const { error: pe } = await svc.from("profiles").upsert({ id: user.id, full_name: ROOT.name, role: "owner", active: true });
if (pe) throw pe;

const c = createClient(st.API_URL, st.ANON_KEY, opts);
const { error: se } = await c.auth.signInWithPassword({ email: ROOT.email, password: ROOT.password });
if (se) throw se;
const { data: factors, error: fe } = await c.auth.mfa.listFactors();
if (fe) throw fe;

// per root e-mail: the factor enrolled last and its secret
const SHARED = sharedFile("interya-dev-root-totp.json");
let kept = {};
try { kept = JSON.parse(readFileSync(SHARED, "utf8")); } catch { /* first run on this machine */ }
const known = kept[ROOT.email];
let secret, uri;
if (known && (factors?.totp ?? []).some((f) => f.id === known.factorId && f.status === "verified")) {
  ({ secret, uri } = known);
} else {
  for (const f of factors?.all ?? []) {
    const { error: de } = await svc.auth.admin.mfa.deleteFactor({ userId: user.id, id: f.id });
    if (de) throw de;
  }
  const { data: en, error: ee } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "dev-root" });
  if (ee) throw ee;
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
  if (error) throw error;
  ({ secret, uri } = { secret: en.totp.secret, uri: en.totp.uri });
  kept[ROOT.email] = { factorId: en.id, secret, uri };
  writeFileSync(SHARED, JSON.stringify(kept, null, 2));
}
writeFileSync(new URL(`./${id.file}`, import.meta.url), JSON.stringify({ email: ROOT.email, password: ROOT.password, totpSecret: secret, otpauth: uri }, null, 2));
console.log(`dev root ready (local only): ${ROOT.email} / ${ROOT.password}${known?.secret === secret ? " (two-step factor kept)" : " (new two-step factor)"}`);
