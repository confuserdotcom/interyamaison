// Runs every `e2e:*` script in package.json, one after another, against the server already
// running on :3112 (CON-102, .github/workflows/nightly.yml). Unlike `a && b && c` it keeps
// going after a failure, so one red script does not hide the others.
//
// Each script's output goes to $RUNNER_TEMP/nightly/<name>.log (or $TMPDIR locally). A table
// of name, minutes and result goes to stdout and, on GitHub, to the run's summary page.
// Exits 1 when any script failed.
//
// Locally:  node scripts/e2e/nightly.mjs            every script
//           node scripts/e2e/nightly.mjs admin shop  only those
//           node scripts/e2e/nightly.mjs --skip studio  all but those
// NIGHTLY_SCRIPT_MIN sets the time limit per script (default 25).
import { spawn } from "node:child_process";
import { appendFileSync, createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Per script, both sizes: a hung browser must not eat the whole night. The studio test takes about
// 4.5 minutes per size on a desktop with a graphics card and did not finish in 10 on the runner,
// which draws the 3D in software; wall-size and budget did not either (CON-281).
const PER_SCRIPT_MS = (Number(process.env.NIGHTLY_SCRIPT_MIN) || 25) * 60_000;

const scripts = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).scripts)
  .filter((k) => k.startsWith("e2e:"))
  .map((k) => k.slice(4));
const args = process.argv.slice(2);
const skip = args[0] === "--skip" ? args.slice(1) : [];
const only = skip.length ? [] : args;
const run = only.length ? scripts.filter((s) => only.includes(s)) : scripts.filter((s) => !skip.includes(s));
if (skip.some((s) => !scripts.includes(s))) throw new Error(`unknown script: ${skip.filter((s) => !scripts.includes(s)).join(", ")}`);
if (only.length && run.length !== only.length) throw new Error(`unknown script: ${only.filter((s) => !scripts.includes(s)).join(", ")}`);

const dir = join(process.env.RUNNER_TEMP ?? process.env.TMPDIR ?? "/tmp", "nightly");
mkdirSync(dir, { recursive: true });

function one(name) {
  return new Promise((done) => {
    const log = createWriteStream(join(dir, `${name}.log`));
    const child = spawn("npm", ["run", "--silent", `e2e:${name}`], { stdio: ["ignore", "pipe", "pipe"], detached: true });
    child.stdout.pipe(log);
    child.stderr.pipe(log);
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      log.write(`\n[nightly] stopped after ${PER_SCRIPT_MS / 60_000} min\n`);
      // ask first, so the script closes its browser (browser.mjs): killed outright, it left Chrome running
      const stop = (signal) => { try { process.kill(-child.pid, signal); } catch { /* already gone */ } };
      stop("SIGTERM");
      setTimeout(() => stop("SIGKILL"), 10_000).unref();
    }, PER_SCRIPT_MS);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      log.end();
      done(late || signal ? "timed out" : code === 0 ? "passed" : "failed");
    });
  });
}

const rows = [];
for (const name of run) {
  const t = Date.now();
  const result = await one(name);
  const min = ((Date.now() - t) / 60_000).toFixed(1);
  rows.push({ name, min, result });
  console.log(`${result === "passed" ? "✓" : "✗"} e2e:${name}  ${min} min  ${result}`);
}

const bad = rows.filter((r) => r.result !== "passed");
const total = rows.reduce((n, r) => n + Number(r.min), 0).toFixed(1);
const table = [
  `### Nightly browser tests: ${rows.length - bad.length}/${rows.length} passed, ${total} min`,
  "",
  "| Script | Minutes | Result |",
  "|---|---|---|",
  ...rows.map((r) => `| \`e2e:${r.name}\` | ${r.min} | ${r.result === "passed" ? "passed" : `**${r.result}**`} |`),
  "",
  bad.length ? `Logs of the failed scripts are in the \`nightly-logs\` artifact.` : "",
].join("\n");
console.log(`\n${table}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
process.exit(bad.length ? 1 : 0);
