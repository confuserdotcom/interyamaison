import { execFileSync } from "node:child_process";

/** Reads the local Supabase's URL and keys so tests never need a .env file. */
export default function setup() {
  const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" });
  const s = JSON.parse(out.slice(out.indexOf("{")));
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(s.API_URL)) {
    throw new Error(`refusing to test against ${s.API_URL}`);
  }
  process.env.TEST_SUPABASE_URL = s.API_URL;
  process.env.TEST_SUPABASE_ANON_KEY = s.ANON_KEY;
  process.env.TEST_SUPABASE_SERVICE_KEY = s.SERVICE_ROLE_KEY;
}
