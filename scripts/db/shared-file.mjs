// A file every checkout on this machine shares: the main one and each worktree use the one local
// database, so what they keep about it (two-step secrets) must be kept in one place too.
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** `name` next to the repository's shared .git folder, so every worktree finds the same file */
export function sharedFile(name) {
  const here = fileURLToPath(new URL(".", import.meta.url));
  try {
    const common = execFileSync("git", ["rev-parse", "--git-common-dir"], { cwd: here, encoding: "utf8" }).trim();
    return join(resolve(here, common), name);
  } catch {
    return join(tmpdir(), name);
  }
}
