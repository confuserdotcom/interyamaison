import { supabaseStatus } from "../../scripts/db/local-status.mjs";

/**
 * Reads the local Supabase's URL and keys so tests never need a .env file. The shared helper runs
 * the CLI through a shell (npx is npx.cmd on Windows) and checks the stack answers.
 */
export default async function setup() {
  const s = await supabaseStatus();
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(s.API_URL)) {
    throw new Error(`refusing to test against ${s.API_URL}`);
  }
  process.env.TEST_SUPABASE_URL = s.API_URL;
  process.env.TEST_SUPABASE_ANON_KEY = s.ANON_KEY;
  process.env.TEST_SUPABASE_SERVICE_KEY = s.SERVICE_ROLE_KEY;
}
