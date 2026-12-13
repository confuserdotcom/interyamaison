// Shared helper: run the local Supabase CLI and return its JSON status.
// On Windows `npx` is `npx.cmd`, so execFileSync without shell throws ENOENT.
// `shell: true` makes node resolve the .cmd shim on both Windows and unix.
import { execFileSync } from "node:child_process";

export function supabaseStatus() {
  // Pass the whole command as one string. Passing an args array with
  // `shell: true` triggers Node's DEP0190 deprecation warning; the string
  // form runs the same shim without it.
  const raw = execFileSync("npx supabase status -o json", {
    encoding: "utf8",
    shell: true,
    stdio: ["ignore", "pipe", "ignore"],
  });
  // npx can print noise before the JSON object; take from the first "{" on.
  return JSON.parse(raw.slice(raw.indexOf("{")));
}