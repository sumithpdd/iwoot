import path from "path"
import { defineConfig } from "vitest/config"

/**
 * IWOOT unit-test runner.
 *
 * All unit tests live under `tests/` (kept separate from app source).
 * Domain tests must mock repositories / Storage — never hit live Firebase.
 * See `docs/TESTING.md`.
 */
export default defineConfig({
  test: {
    name: "iwoot-unit",
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules", ".next", "dist", "coverage"],
    clearMocks: true,
    restoreMocks: true,
    mockReset: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "./coverage",
      include: [
        "lib/utils/**/*.ts",
        "lib/server/resale/**/*.ts",
        "lib/server/ai/inventory-tool-handlers.ts",
        "lib/server/groceries.ts",
      ],
      exclude: ["**/*.test.ts", "tests/**", "**/*.d.ts"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
})
