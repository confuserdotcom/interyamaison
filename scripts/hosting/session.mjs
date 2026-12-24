// Signs the local owner in (password + two-step code) and returns the Cookie header a browser would send.
// Local Supabase only. Run `npm run db:seed-users` first if the owner does not exist.
import { readFileSync } from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { sharedFile } from "../db/shared-file.mjs";
import { totp } from "../e2e/totp.mjs";

export async function ownerCookie() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!/127\.0\.0\.1|localhost/.test(url ?? "")) throw new Error("local Supabase only");
  const jar = new Map();
  const sb = createServerClient(url, key, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (l) => l.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
  } });
  const { error } = await sb.auth.signInWithPassword({ email: "proprio@interya.test", password: "local-owner-pass-2026" });
  if (error) throw error;
  const kept = JSON.parse(readFileSync(sharedFile("interya-seed-totp.json"), "utf8")).owner;
  const r = await sb.auth.mfa.challengeAndVerify({ factorId: kept.factorId, code: totp(kept.secret) });
  if (r.error) throw r.error;
  await new Promise((d) => setTimeout(d, 200)); // the cookie writes follow the auth event
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}
