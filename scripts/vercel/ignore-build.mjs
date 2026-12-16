// Vercel's "ignored build step" (vercel.json ignoreCommand): exit 0 skips the build, exit 1 builds.
// Vercel builds a preview of every push to every open pull request, and the free plan stops at 100
// a day: a push that only changes the docs need not use one. Production always builds.
// What changed is read against the branch's last deployment (VERCEL_GIT_PREVIOUS_SHA); when that is
// missing or not in Vercel's shallow clone, it builds.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** docs/ and the markdown in the top folder (AGENTS.md, README.md…): nothing the site is built from */
const isDocs = (f) => f.startsWith("docs/") || (/^[^/]+\.md$/.test(f));

/** true when this build can be skipped */
export function skip({ env, files }) {
  if (env !== "preview" || !files || files.length === 0) return false;
  return files.every(isDocs);
}

function changed(since) {
  if (!since) return null;
  try {
    return execFileSync("git", ["diff", "--name-only", since, "HEAD"], { encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    return null;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const files = changed(process.env.VERCEL_GIT_PREVIOUS_SHA);
  const yes = skip({ env: process.env.VERCEL_ENV, files });
  console.log(yes ? `skipped: only the docs changed (${files.length} file${files.length === 1 ? "" : "s"})` : "building");
  process.exit(yes ? 0 : 1);
}
