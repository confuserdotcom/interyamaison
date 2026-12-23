// The admin assistant's eval (CON-336): 40 tasks as the owner types them, each with a checker.
//   node scripts/assistant/eval.mjs --replay       free, in `npm run check`
//   node scripts/assistant/eval.mjs                every option
// A PAID run needs --live and --pay=<usd>, and the owner's yes. Guide: docs/runbooks/assistant-eval.md.
//
// The app's own TypeScript is loaded through vite, already here with vitest: the eval runs the same
// loop, prompt and tools as the site, not a copy of them.
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../..", import.meta.url));
const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
process.chdir(root);
const vite = await createServer({
  root, configFile: false, envFile: false, appType: "custom", logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: [
    { find: /^server-only$/, replacement: at("tests/empty.ts") },
    // there is no Next around it: each read goes to the database
    { find: /^next\/cache$/, replacement: at("scripts/assistant/eval/next-cache.ts") },
    { find: /^@\//, replacement: at("") },
  ] },
});
let code = 1;
try {
  const { main } = await vite.ssrLoadModule("/scripts/assistant/eval/cli.ts");
  code = await main(process.argv.slice(2));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
} finally {
  await vite.close();
}
// something in the app may keep a timer: the work is over, so is the process
process.exit(code);
