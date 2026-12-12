// Writes supabase/seed/role_caps.sql from the permission matrix (D30).
// `npm run gen:caps`; `npm run gen:caps -- --check` fails when the file is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { roleCapsSql } from "../lib/admin/permissions/matrix.ts";

const file = new URL("../supabase/seed/role_caps.sql", import.meta.url);
const sql = roleCapsSql();
if (process.argv.includes("--check")) {
  let now = "";
  try { now = readFileSync(file, "utf8"); } catch {}
  // Git on Windows checks text files out with CRLF (core.autocrlf); compare line endings agnostically.
  if (now.replace(/\r\n/g, "\n") !== sql) { console.error("role_caps.sql is out of date: run npm run gen:caps and add a migration"); process.exit(1); }
  console.log("role_caps.sql matches the matrix");
} else {
  writeFileSync(file, sql);
  console.log("wrote supabase/seed/role_caps.sql");
}
