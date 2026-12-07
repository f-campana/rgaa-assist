import { defineConfig } from "vitest/config";

/** Post-build privacy suite (design 4.2, 4.3). Fails on code without the guard, by design: `pnpm test:privacy`. */
export default defineConfig({
  test: {
    include: ["tests/privacy/**/*.privacy.ts"],
    // Fails the run if a test leaves a rgaa-* or qx* entry in the system temp folder. Run the suites one at a time.
    globalSetup: ["tests/support/temp-guard.ts"],
    fileParallelism: false,
    testTimeout: 180_000,
  },
});
