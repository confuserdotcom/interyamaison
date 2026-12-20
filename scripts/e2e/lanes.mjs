// Runs lanes of browser checks side by side against one server, for CI (the "check" job).
//   node scripts/e2e/lanes.mjs "<lane>" "<lane>" ...
// A lane is commands on separate lines, run one after another; every command runs even when one
// before it failed, so a single run shows every failure. The lanes run at once: each script
// waits on its own headless Chrome most of the time, so on a runner with several cores they no
// longer queue behind each other. Each lane's output is printed in one block when it ends, never
// interleaved. Exits 1 when any command failed. Keep anything that measures time (studio-perf)
// out of the lanes: sharing the machine would change what it measures.
import { spawn } from "node:child_process";

const lanes = process.argv.slice(2).map((l) => l.split("\n").map((c) => c.trim()).filter((c) => c && !c.startsWith("#")));
if (!lanes.length) {
  console.error('usage: node scripts/e2e/lanes.mjs "cmd a\\ncmd b" "cmd c"');
  process.exit(2);
}

const run = (cmd) => new Promise((done) => {
  const t0 = Date.now();
  let out = "";
  const p = spawn("bash", ["-c", cmd], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { out += d; });
  p.on("close", (code) => done({ cmd, code: code ?? 1, out, s: Math.round((Date.now() - t0) / 1000) }));
});

const t0 = Date.now();
const results = await Promise.all(lanes.map(async (cmds, i) => {
  const mine = [];
  for (const cmd of cmds) {
    const r = await run(cmd);
    mine.push(r);
    // one lane's block, printed as soon as that command ends so a long lane still shows progress
    console.log(`\n::group::lane ${i + 1} · ${r.code === 0 ? "ok" : `FAILED (${r.code})`} · ${r.s}s · ${cmd}`);
    process.stdout.write(r.out.endsWith("\n") ? r.out : `${r.out}\n`);
    console.log("::endgroup::");
  }
  return mine;
}));

const failed = results.flat().filter((r) => r.code !== 0);
console.log(`\nlanes: ${results.flat().length} commands in ${Math.round((Date.now() - t0) / 1000)}s, ${failed.length} failed`);
for (const r of failed) console.log(`  FAILED: ${r.cmd}`);
process.exit(failed.length ? 1 : 0);
