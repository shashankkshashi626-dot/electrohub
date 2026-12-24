import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const chrome = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
// Runs against a production build (npm run build first) with its own empty database.
export default defineConfig({
  testDir: "tests/e2e", workers: 1, timeout: 90_000, retries: 0, reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", viewport: { width: 1366, height: 900 }, launchOptions: { executablePath: chrome, args: ["--no-sandbox"] }, trace: "retain-on-failure" },
  webServer: { command: "node tests/e2e/server.mjs", url: "http://localhost:3100/api/health", timeout: 90_000, reuseExistingServer: false, stdout: "pipe" },
});
