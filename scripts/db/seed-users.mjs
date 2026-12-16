// Local test team: one person per role. Owner, manager and accountant get the two-step login set up.
// Refuses to run against anything but the local Supabase.
//
// Every checkout on a machine (the main one and each worktree) shares the one local database. A
// two-step secret is therefore kept while it still works, in a file all checkouts read: enrolling a
// new one each run made a session that seeded mid-test break another session's manager sign-in
// ("Code incorrect ou expiré", CON-236).
import { supabaseStatus } from "./local-status.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { totp } from "../e2e/totp.mjs";

const st = await supabaseStatus();
if (!/127\.0\.0\.1|localhost/.test(st.API_URL)) throw new Error("local Supabase only");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(st.API_URL, st.SERVICE_ROLE_KEY, opts);
const TEAM = {
  owner: { email: "proprio@interya.test", password: "local-owner-pass-2026", name: "Propriétaire Local", role: "owner" },
  manager: { email: "gerant@interya.test", password: "local-manager-pass-2026", name: "Gérant Local", role: "manager" },
  staff: { email: "atelier@interya.test", password: "local-staff-pass-2026", name: "Atelier Local", role: "staff" },
  artisan: { email: "artisan@interya.test", password: "local-artisan-pass-2026", name: "Artisan Local", role: "artisan" },
  accountant: { email: "compta@interya.test", password: "local-accountant-pass-2026", name: "Comptable Local", role: "accountant" },
};

/** next to the repository's shared .git folder, so every worktree finds the same file */
function sharedFile() {
  const here = fileURLToPath(new URL(".", import.meta.url));
  try {
    const common = execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: here, encoding: "utf8" }).trim();
    return join(resolve(here, common), "interya-seed-totp.json");
  } catch {
    return join(tmpdir(), "interya-seed-totp.json");
  }
}
const SHARED = sharedFile();
/** per person: the factor enrolled last and its secret */
let kept = {};
try { kept = JSON.parse(readFileSync(SHARED, "utf8")); } catch { /* first run on this machine */ }

const { data: list, error: le } = await svc.auth.admin.listUsers({ perPage: 1000 });
if (le) throw le;
const state = {};
for (const [k, u] of Object.entries(TEAM)) {
  let user = list.users.find((x) => x.email === u.email);
  if (!user) {
    const { data: created, error: ce } = await svc.auth.admin.createUser({ email: u.email, password: u.password, email_confirm: true });
    if (ce) throw new Error(`${k}: create: ${ce.message}`);
    user = created.user;
  }
  if (!user) throw new Error(`${k}: Supabase returned no user`);
  const { error } = await svc.from("profiles").upsert({ id: user.id, full_name: u.name, role: u.role, active: true });
  if (error) throw new Error(`${k}: ${error.message}`);
  state[k] = { email: u.email, password: u.password };
}

// two-step login: keep the factor if it is still the one we know, else drop old factors, enroll, verify once
async function enrollTotp(k) {
  const c = createClient(st.API_URL, st.ANON_KEY, opts);
  const { error: se } = await c.auth.signInWithPassword({ email: TEAM[k].email, password: TEAM[k].password });
  if (se) throw new Error(`${k}: sign in: ${se.message}`);
  const id = (await c.auth.getUser()).data.user?.id;
  if (!id) throw new Error(`${k}: not signed in`);
  const { data: factors, error: fe } = await c.auth.mfa.listFactors();
  if (fe) throw new Error(`${k}: list factors: ${fe.message}`);
  const known = kept[k];
  if (known && (factors?.totp ?? []).some((f) => f.id === known.factorId && f.status === "verified")) {
    state[k].totpSecret = known.secret;
    return;
  }
  for (const f of factors?.all ?? []) await svc.auth.admin.mfa.deleteFactor({ userId: id, id: f.id });
  const { data: en, error: ee } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "e2e" });
  if (ee) throw new Error(`${k}: enroll: ${ee.message}`);
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: en.id, code: totp(en.totp.secret) });
  if (error) throw error;
  state[k].totpSecret = en.totp.secret;
  kept[k] = { factorId: en.id, secret: en.totp.secret };
}
for (const k of ["owner", "manager", "accountant"]) await enrollTotp(k);
// the public form allows 5 requests an hour per address, and locally every test comes from 127.0.0.1
const { error: rle } = await svc.from("rate_limits").delete().neq("key", "");
if (rle) throw new Error(`rate_limits: ${rle.message}`);
writeFileSync(SHARED, JSON.stringify(kept, null, 2));
writeFileSync(new URL("./.seed-state.json", import.meta.url), JSON.stringify(state, null, 2));
console.log("seeded: owner, manager, staff, artisan, accountant (local only)");
