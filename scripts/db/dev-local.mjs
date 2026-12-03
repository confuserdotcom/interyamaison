// Start the site against the LOCAL Supabase only: `node scripts/db/dev-local.mjs <port> [dev|start]`.
// Reads the local stack's address and keys from `supabase status` (like seed-users.mjs) and never prints them.
// Invite links point at this same server, so a second checkout on another port does not catch them.
import { execFileSync, spawn } from "node:child_process";

const port = process.argv[2] ?? "3113";
const mode = process.argv[3] === "start" ? "start" : "dev";
const st = JSON.parse((s => s.slice(s.indexOf("{")))(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" })));
const url = st.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? "")) {
  console.error("refusing: the Supabase in `supabase status` is not local");
  process.exit(1);
}
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: st.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: st.SERVICE_ROLE_KEY,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
};
const child = spawn("npx", ["next", mode, "-p", port], { env, stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));
