import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    // Fails the run if a test leaves a rgaa-* or qx* entry in the system temp folder. Run the suites one at a time.
    globalSetup: ["tests/support/temp-guard.ts"],
  },
});
