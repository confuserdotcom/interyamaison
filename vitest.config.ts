import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // server-only modules hold pure functions worth unit testing
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  test: { include: ["lib/**/*.test.ts", "scripts/**/*.test.ts", "components/motion/**/*.test.ts", "components/admin/**/*.test.tsx"], setupFiles: ["./tests/dom-setup.ts"] },
});
