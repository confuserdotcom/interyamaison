// CON-54: compare a database's migration history with supabase/migrations/.
// Usage: node scripts/db/migration-drift.mjs [--local | --remote[=<ref|branch|url>]]
// Read-only: it lists and reports, it never pushes. Applying anything needs the owner's yes.
//
// Flags:
//   --local   the local stack (default, and what you get for any other flag)
//   --remote  the linked project
//   --remote=<ref>  a project ref (20 lowercase letters), a branch name, or a URL
// The CLI prints noise plus a boxed table on stdout; rows are parsed by shape, not by columns.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { supabaseStatus } from "./local-status.mjs";

function run(cmd) {
  // One string, shell: true: on Windows `npx` is npx.cmd (see scripts/db/local-status.mjs).
  return execFileSync(cmd, { encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "pipe"] });
}

const args = process.argv.slice(2);
const remoteArg = args.find((a) => a === "--remote" || a.startsWith("--remote="));
if (args.some((a) => a.startsWith("--project-ref"))) {
  console.error("--project-ref is not a flag of `supabase migration list`; use --remote=<ref>.");
  process.exit(2);
}
if (args.some((a) => a === "--local" && remoteArg)) {
  console.error("--local and --remote cannot be combined.");
  process.exit(2);
}

let out;
try {
  if (remoteArg) {
    out = run(
      `npx supabase migration list --workdir supabase --remote=${remoteArg.slice("--remote=".length)}`,
    );
  } else {
    // `supabase migration list --workdir supabase` ignores [db] port in config.toml
    // and defaults to 54322. On Windows that port can be inside a Hyper-V excluded
    // range, so the CLI default is wrong here. Ask `supabase status` for the real
    // port (config.toml -> running stack) and hand it over with --db-url.
    // supabaseStatus is async: without the await it returned a Promise, the URL
    // read as empty, and the list went to 54322 on every machine (CON-239).
    // A stack that is down fails here, with the fix in the message, instead of
    // falling back to a port where nothing listens.
    let dbUrl;
    try {
      const st = await supabaseStatus();
      dbUrl = st.DB_URL || st.DB?.URL;
    } catch (e) {
      console.error(`Cannot reach the local stack.\n${e.message}`);
      process.exit(1);
    }
    if (!dbUrl) {
      console.error("`supabase status` gave no DB_URL. Is the local stack fully started? Try `npx supabase start`.");
      process.exit(1);
    }
    out = run(`npx supabase migration list --workdir supabase --db-url "${dbUrl}"`);
  }
} catch (e) {
  console.error(e.stderr || e.message);
  process.exit(1);
}

// Supabase CLI v3 prints one JSON object: {"migrations":[{"local","remote","time"}]},
// where an empty string means "not there". Older CLIs print a table instead.
const rows = [];
const json = out.match(/\{"migrations":\[[\s\S]*\}\s*$/m);
if (json) {
  for (const m of JSON.parse(json[0]).migrations) {
    const version = m.local || m.remote;
    if (version) rows.push({ version, local: Boolean(m.local), remote: Boolean(m.remote) });
  }
}
// The table: each row holds a 14-digit version and two cells (local, remote). A cell is
// applied when it is not empty and not the "-" placeholder; box-drawing pipes are
// part of the frame, so strip them before counting cells.
for (const line of json ? [] : out.split(/\r?\n/)) {
  const m = line.match(/^\s*(\d{14})\b(.*)$/);
  if (!m) continue;
  const cells = m[2]
    .split(/[│|]/)
    .map((c) => c.trim())
    .filter((c) => c !== "");
  rows.push({
    version: m[1],
    local: cells.length > 0 && cells[0] !== "-",
    remote: cells.length > 1 && cells[1] !== "-",
  });
}

// No row at all means the list could not be read (a new output format, or no
// link); saying "0 applied, push everything" then would be dangerously wrong.
if (rows.length === 0) {
  console.error("Could not read any migration from `supabase migration list`. Output was:\n" + out);
  process.exit(1);
}

const localFiles = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .map((f) => ({ version: f.split("_")[0], file: f }))
  .sort((a, b) => a.version.localeCompare(b.version));

const localVersions = new Set(localFiles.map((f) => f.version));
const remoteVersions = new Set(rows.filter((r) => r.remote).map((r) => r.version));

const missingOnRemote = localFiles.filter((f) => !remoteVersions.has(f.version));
const remoteOnly = rows.filter((r) => r.remote && !localVersions.has(r.version));

console.log(`local files: ${localFiles.length}, applied on target: ${remoteVersions.size}`);
console.log(`missing on target (a push would add): ${missingOnRemote.length}`);
for (const f of missingOnRemote) console.log(`  + ${f.file}`);
console.log(`target only (main does not have): ${remoteOnly.length}`);
for (const r of remoteOnly) console.log(`  - ${r.version}`);
if (remoteOnly.length > 0) {
  console.error("\nSTOP: the target has migrations that main does not. Do not push. Decide first (CON-54).");
  process.exit(1);
}
if (missingOnRemote.length === 0) {
  console.log("in line: the target has every migration in main.");
}