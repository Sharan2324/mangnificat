import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["QA/suites/**/*.qa.ts"],
    exclude: ["node_modules/**", ".next/**"],
    testTimeout: 60_000,
    hookTimeout: 90_000,
    fileParallelism: false,
    setupFiles: ["tests/setup/vitest.setup.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "../../src"),
      "server-only": path.resolve(
        import.meta.dirname,
        "../../tests/mocks/server-only.ts"
      ),
    },
  },
});
