// Creates the first manager on a Supabase project and prints a one-time link.
// Safe to run again: an existing account gets a fresh link to set its password.
// Run by the owner on their own machine:
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… SITE_URL=https://… node scripts/db/create-manager.mjs email "Full Name"
import { createClient } from "@supabase/supabase-js";

const [email, name] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY, site = process.env.SITE_URL;
if (!email || !name || !url || !key || !site) { console.error("usage: see the comment at the top"); process.exit(1); }
const s = createClient(url, key, { auth: { persistSession: false } });

let type = "invite";
let { data, error } = await s.auth.admin.generateLink({ type, email, options: { data: { full_name: name } } });
const created = !error;
if (error && /already|registered|exists/i.test(error.message)) {
  type = "recovery";
  ({ data, error } = await s.auth.admin.generateLink({ type, email }));
}
if (error) { console.error(error.message); process.exit(1); }

const { error: e2 } = await s.from("profiles").upsert({ id: data.user.id, full_name: name, role: "manager" }, { onConflict: "id" });
if (e2) {
  if (created) await s.auth.admin.deleteUser(data.user.id);
  console.error(e2.message); process.exit(1);
}
const link = new URL("/admin/auth/confirm", site);
link.searchParams.set("token_hash", data.properties.hashed_token);
link.searchParams.set("type", type);
link.searchParams.set("next", "/admin/password");
console.log(`Open within 1 hour (one use only):\n${link}`);
