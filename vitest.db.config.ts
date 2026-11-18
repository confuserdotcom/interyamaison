import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Database tests: run against the local Supabase (`npm run db:start` first). */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    globalSetup: ["tests/db/setup.ts"],
    fileParallelism: false,
    testTimeout: 20000,
  },
});
