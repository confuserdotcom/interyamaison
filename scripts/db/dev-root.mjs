// A local dev account with every right: root@interya.local / rootrootroot, manager role,
// two-step login enrolled (secret written to scripts/db/.dev-root.json, gitignored).
// Refuses to run against anything but the local Supabase.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../e2e/totp.mjs";

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const ROOT = { email: "root@interya.local", password: "rootrootroot", name: "Root (dev)" };

const { data: list } = await svc.auth.admin.listUsers({ perPage: 1000 });
let user = list.users.find((x) => x.email === ROOT.email);
if (!user) {
  const r = await svc.auth.admin.createUser({ email: ROOT.email, password: ROOT.password, email_confirm: true });
  if (r.error) throw r.error;
  user = r.data.user;
}
else await svc.auth.admin.updateUserById(user.id, { password: ROOT.password });
const { error: pe } = await svc.from("profiles").upsert({ id: user.id, full_name: ROOT.name, role: "manager", active: true });
if (pe) throw pe;

const c = createClient(st.API_URL, st.ANON_KEY, opts);
const { error: le } = await c.auth.signInWithPassword({ email: ROOT.email, password: ROOT.password });
if (le) throw le;
const { data: factors } = await c.auth.mfa.listFactors();
for (const f of factors.all) await svc.auth.admin.mfa.deleteFactor({ userId: user.id, id: f.id });
const { data: en, error: ee } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "dev-root" });
if (ee) throw ee;
const { error } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
if (error) throw error;
writeFileSync(new URL("./.dev-root.json", import.meta.url), JSON.stringify({ email: ROOT.email, password: ROOT.password, totpSecret: en.totp.secret, otpauth: en.totp.uri }, null, 2));
console.log("dev root ready (local only): root@interya.local / rootrootroot");
