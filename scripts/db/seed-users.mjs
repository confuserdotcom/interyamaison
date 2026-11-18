// Local test team: a manager (with two-step login set up) and a staff member.
// Refuses to run against anything but the local Supabase.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../e2e/totp.mjs";

const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const TEAM = {
  manager: { email: "gerant@interya.test", password: "local-manager-pass-2026", name: "Gérant Local", role: "manager" },
  staff: { email: "atelier@interya.test", password: "local-staff-pass-2026", name: "Atelier Local", role: "staff" },
};

const { data: list } = await svc.auth.admin.listUsers({ perPage: 1000 });
const state = {};
for (const [k, u] of Object.entries(TEAM)) {
  let user = list.users.find((x) => x.email === u.email);
  if (!user) user = (await svc.auth.admin.createUser({ email: u.email, password: u.password, email_confirm: true })).data.user;
  await svc.from("profiles").upsert({ id: user.id, full_name: u.name, role: u.role, active: true });
  state[k] = { email: u.email, password: u.password };
}

// two-step login for the manager: drop old factors, enroll, verify once
const c = createClient(st.API_URL, st.ANON_KEY, opts);
await c.auth.signInWithPassword({ email: TEAM.manager.email, password: TEAM.manager.password });
const managerId = (await c.auth.getUser()).data.user.id;
const { data: factors } = await c.auth.mfa.listFactors();
for (const f of factors.all) await svc.auth.admin.mfa.deleteFactor({ userId: managerId, id: f.id });
const { data: en } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "e2e" });
const { error } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
if (error) throw error;
state.manager.totpSecret = en.totp.secret;
// the public form allows 5 requests an hour per address, and locally every test comes from 127.0.0.1
await svc.from("rate_limits").delete().neq("key", "");
writeFileSync(new URL("./.seed-state.json", import.meta.url), JSON.stringify(state, null, 2));
console.log("seeded: manager and staff (local only)");
