// How long CI takes per job, and how often it fails for no reason (CON-103, docs/quality/METRICS.md).
// Reads the run history through the gh CLI; changes nothing.   usage: node scripts/ci-times.mjs
import { execFileSync } from "node:child_process";

const api = (path) => JSON.parse(execFileSync("gh", ["api", `repos/{owner}/{repo}/actions/${path}`], { maxBuffer: 1e8 }));
const runs = [];
for (let page = 1; page <= 6; page++) runs.push(...api(`workflows/ci.yml/runs?status=completed&per_page=100&page=${page}`).workflow_runs);
// a run stopped by a newer push says nothing about speed or reliability
const finished = runs.filter((r) => r.conclusion !== "cancelled");

const minutes = {};
for (const run of finished.slice(0, 50)) {
  for (const j of api(`runs/${run.id}/jobs?per_page=50`).jobs) {
    if (j.conclusion === "success") (minutes[j.name] ??= []).push((new Date(j.completed_at) - new Date(j.started_at)) / 60_000);
  }
}
for (const [job, all] of Object.entries(minutes)) {
  all.sort((a, b) => a - b);
  console.log(`${job}: median ${all[all.length >> 1].toFixed(1)} min, slowest ${all.at(-1).toFixed(1)} min (${all.length} green jobs in the last 50 finished runs)`);
}

// a re-run uses the same commit: red, then green, means nothing in the code was wrong
const flaky = finished.filter((r) => r.conclusion === "success" && r.run_attempt > 1
  && Array.from({ length: r.run_attempt - 1 }, (_, k) => api(`runs/${r.id}/attempts/${k + 1}`).conclusion).includes("failure"));
console.log(`failed, then passed on a re-run of the same commit: ${flaky.length} of ${finished.length} finished runs (${((100 * flaky.length) / finished.length).toFixed(0)} %), ${runs.at(-1).created_at.slice(0, 10)} to ${runs[0].created_at.slice(0, 10)}`);
