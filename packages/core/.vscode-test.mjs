import { defineConfig } from "@vscode/test-cli";

// Integration tests run in a real extension host. The Java fixture is opened as
// the workspace so jdt.ls has something to index, though the tests below do not
// require it to have finished — anything Java-dependent belongs in a suite that
// waits for Standard mode explicitly.
export default defineConfig({
  files: "out/test/**/*.test.js",
  workspaceFolder: "../../fixtures/java",
  mocha: {
    ui: "tdd",
    timeout: 120_000,
    // A stray .only would silently skip the rest of the suite. Allowed locally,
    // rejected in CI, which is what vitest does by default.
    forbidOnly: Boolean(process.env.CI),
  },
});
