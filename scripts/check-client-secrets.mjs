// Fails when a server secret could reach the browser. Run after `next build`.
// Reads .env.local / .env like Next does, so a local build is checked against
// the real local keys, and CI (keys in its env) is checked the same way.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

const SECRET_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "SENTRY_AUTH_TOKEN", "CMI_STORE_KEY", "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "VAPID_PRIVATE_KEY", "WHATSAPP_VERIFY_TOKEN", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "HIGGSFIELD_API_KEY_ID", "HIGGSFIELD_API_KEY_SECRET", "CRON_SECRET", "POSTHOG_PERSONAL_KEY"];
const bad = Object.keys(process.env).filter((k) => k.startsWith("NEXT_PUBLIC_") && /SERVICE|SECRET|PRIVATE|RESEND|TOKEN|STORE_KEY/.test(k));
const secrets = SECRET_NAMES.map((k) => process.env[k]).filter((v) => v && v.length > 12);

// everything a browser can download: JS chunks, prerendered HTML and RSC payloads
const files = [];
const walk = (d) => {
  if (!existsSync(d)) return;
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|html|rsc|json)$/.test(p)) files.push(p);
  }
};
walk(".next/static");
walk(".next/server/app");
if (!files.length) { console.log("FAIL no build found: run `next build` first"); process.exit(1); }

const leaks = files.filter((f) => {
  const s = readFileSync(f, "utf8");
  // the photo scripts (Gemini, service key) run on the atelier's computer only: never in a browser file
  const photoScript = f.startsWith(join(".next", "static")) && /generativelanguage\.googleapis|scripts\/photos/.test(s);
  return photoScript || secrets.some((v) => s.includes(v)) || (f.startsWith(join(".next", "static")) && SECRET_NAMES.some((n) => s.includes(n)));
});
if (bad.length) console.log("FAIL public env names that look secret:", bad.join(", "));
if (leaks.length) console.log("FAIL secrets in browser files:", leaks.join(", "));
if (bad.length || leaks.length) process.exit(1);
console.log(`ok: ${files.length} browser files clean (${secrets.length} secret values checked)`);
