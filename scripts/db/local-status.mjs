// Shared helper: run the local Supabase CLI and return its JSON status.
// On Windows `npx` is `npx.cmd`, so execFileSync without shell throws ENOENT.
// `shell: true` makes node resolve the .cmd shim on both Windows and unix.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// The local stack can listen on a port that differs from supabase/config.toml
// (docker maps whatever is free; this machine runs kong on 53330, config says 54321).
// `.env.local` holds the URL that actually works, so read it here: plain `node scripts/db/*.mjs`
// has no dotenv loader, and `supabase status` only echoes the config file.
function envLocalUrl() {
  try {
    const txt = readFileSync(new URL("../../.env.local", import.meta.url), "utf8");
    const m = txt.match(/^NEXT_PUBLIC_SUPABASE_URL=(\S+)/m);
    return m ? m[1].trim() : undefined;
  } catch {
    return undefined; // no .env.local (CI): fall through to the CLI status
  }
}

export async function supabaseStatus() {
  // Pass the whole command as one string. Passing an args array with
  // `shell: true` triggers Node's DEP0190 deprecation warning; the string
  // form runs the same shim without it.
  const raw = execFileSync("npx supabase status -o json", {
    encoding: "utf8",
    shell: true,
    stdio: ["ignore", "pipe", "ignore"],
  });
  // npx can print noise before the JSON object; take from the first "{" on.
  const st = JSON.parse(raw.slice(raw.indexOf("{")));
  // `supabase status` caches its last run: after a `supabase stop` it can
  // report an API_URL that is no longer listening (e.g. 54321 after the
  // stack came up on 53330). Trust the running container, not the cache:
  // probe the health endpoint and fail loudly with the fix if it is dead.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || envLocalUrl() || st.API_URL;
  try {
    const res = await fetch(url + "/auth/v1/health", { signal: AbortSignal.timeout(3000) });
    if (res.ok) return { ...st, API_URL: url };
  } catch {
    // fall through to the error below
  }
  throw new Error(
    `supabase status reports ${st.API_URL}, but nothing answers there.\n` +
      "Fix: run `npx supabase start` in this project (or update NEXT_PUBLIC_SUPABASE_URL in .env.local to the port the stack actually listens on)."
  );
}
