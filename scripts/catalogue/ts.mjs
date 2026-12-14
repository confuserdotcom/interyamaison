// Lets a Node script import the site's TypeScript (lib/...) as Next.js does: "@/" is the repo
// root, and "./catalog" finds catalog.ts. Node strips the types itself; nothing to install.
// Import this first, then import the .ts modules with a dynamic import().
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const isFile = (p) => existsSync(p) && statSync(p).isFile();

registerHooks({
  resolve(spec, ctx, next) {
    const local = spec.startsWith("@/") ? pathToFileURL(ROOT + spec.slice(2)) : spec.startsWith(".") && ctx.parentURL?.endsWith(".ts") ? new URL(spec, ctx.parentURL) : null;
    if (!local) return next(spec, ctx);
    const path = fileURLToPath(local);
    for (const p of [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`]) if (isFile(p)) return next(pathToFileURL(p).href, ctx);
    return next(spec, ctx);
  },
});
