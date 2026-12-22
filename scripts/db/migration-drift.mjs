// CON-54: compare a database's migration history with supabase/migrations/.
// Usage: node scripts/db/migration-drift.mjs [--local | --remote[=<ref|branch|url>]]
// Read-only: it lists and reports, it never pushes. Applying anything needs the owner's yes.
// Run it from the repo root, in a checkout of an up-to-date origin/main (CON-413: a stale
// checkout once read "0 applied, 52 missing" on live, which had all of them).
//
// Flags:
//   --local   the local stack (default, and what you get for any other flag)
//   --remote  the linked project
//   --remote=<ref>  a project ref (20 lowercase letters), a branch name, or a URL
// Parsing lives in ./migration-list.mjs, tested by ./migration-list.test.ts.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { supabaseStatus } from "./local-status.mjs";
import { cliError, compareDrift, listArgs, parseMigrationList } from "./migration-list.mjs";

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

// The files compared are this checkout's. Behind origin/main, the answer is about an
// old main: say so before anyone trusts the totals (as of the last `git fetch`).
try {
  const behind = Number(run("git rev-list --count HEAD..origin/main").trim());
  if (behind > 0) {
    console.error(
      `WARNING: this checkout is ${behind} commit(s) behind origin/main. ` +
        "The totals below compare the target with an old main; run from an up-to-date origin/main.\n",
    );
  }
} catch {
  // not a git checkout, or no origin/main: nothing to compare against
}

let dbUrl;
if (!remoteArg) {
  // `supabase migration list` ignores [db] port in config.toml and defaults to 54322.
  // On Windows that port can be inside a Hyper-V excluded range, so the CLI default is
  // wrong here. Ask `supabase status` for the real port (config.toml -> running stack)
  // and hand it over with --db-url.
  // supabaseStatus is async: without the await it returned a Promise, the URL read as
  // empty, and the list went to 54322 on every machine (CON-239).
  // A stack that is down fails here, with the fix in the message, instead of falling
  // back to a port where nothing listens.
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
}

const cmd = ["npx", "supabase", ...listArgs(remoteArg, dbUrl).map((a) => (a.includes("://") ? `"${a}"` : a))].join(" ");
let out;
try {
  out = run(cmd);
} catch (e) {
  // CLI v3 prints its error as JSON on stdout; stderr holds only npm notices.
  console.error(cliError(e.stdout ?? "") ?? (e.stderr || e.message));
  process.exit(1);
}

let rows;
try {
  rows = parseMigrationList(out);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
// No row at all means the list could not be read (a new output format, or no link);
// saying "0 applied, push everything" then would be dangerously wrong.
if (rows.length === 0) {
  console.error("Could not read any migration from `supabase migration list`. Output was:\n" + out);
  process.exit(1);
}

const drift = compareDrift(readdirSync("supabase/migrations"), rows);
console.log(`local files: ${drift.localCount}, applied on target: ${drift.appliedCount}`);
console.log(`missing on target (a push would add): ${drift.missingOnTarget.length}`);
for (const f of drift.missingOnTarget) console.log(`  + ${f}`);
console.log(`target only (main does not have): ${drift.targetOnly.length}`);
for (const v of drift.targetOnly) console.log(`  - ${v}`);
if (drift.targetOnly.length > 0) {
  console.error("\nSTOP: the target has migrations that main does not. Do not push. Decide first (CON-54).");
  process.exit(1);
}
if (drift.missingOnTarget.length === 0) {
  console.log("in line: the target has every migration in main.");
}
