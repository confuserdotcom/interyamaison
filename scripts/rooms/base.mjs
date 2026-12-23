// Where a build loads the 3D room sets from (CON-442). next.config.ts asks at every build, so nobody
// has to remember a setting: a build on a laptop serves them from public/rooms/, and only Vercel's
// builds send visitors to storage. Before, a local build used the live storage unless
// NEXT_PUBLIC_ROOMS_BASE was set by hand, and every test browser, which starts with an empty cache,
// downloaded several MB of rooms from it again, out of the free plan's monthly egress (CON-259).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const LOCAL = "/rooms/";

/** downloads only these files: they come from this machine's shared copy when it has them */
function fetchMissing(root, files) {
  const r = spawnSync(process.execPath, [join(root, "scripts", "rooms", "download.mjs"), ...files], { cwd: root, stdio: "inherit" });
  return r.status === 0;
}

/**
 * NEXT_PUBLIC_ROOMS_BASE for this build: "/rooms/" for public/rooms/, "" for the address in
 * lib/roomFiles.json (storage). A value set by hand or by CI wins.
 * A file already in public/rooms/ is never replaced, even when it differs from the manifest: it may
 * be a set just packed and not published yet.
 * @param {{ root?: string, env?: Record<string, string | undefined>, fetchFiles?: (root: string, files: string[]) => boolean, warn?: (text: string) => void }} [options]
 */
export function roomsBase({ root = process.cwd(), env = process.env, fetchFiles = fetchMissing, warn = console.warn } = {}) {
  if (env.NEXT_PUBLIC_ROOMS_BASE) return env.NEXT_PUBLIC_ROOMS_BASE;
  if (env.VERCEL) return "";
  const { files } = JSON.parse(readFileSync(join(root, "lib", "roomFiles.json"), "utf8"));
  const missing = Object.keys(files).filter((f) => !existsSync(join(root, "public", "rooms", f)));
  if (!missing.length || fetchFiles(root, missing)) return LOCAL;
  warn("3D rooms: could not put them in public/rooms/, so this build loads them from the live storage and uses its monthly allowance. Run: node scripts/rooms/download.mjs");
  return "";
}
