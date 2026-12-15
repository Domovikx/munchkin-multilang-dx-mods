import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(configDir, "..", "..");

export default defineConfig({
  testDir: path.join(configDir, "e2e"),
  outputDir: path.join(repoRoot, "tmp", "e2e", "manager", "artifacts"),
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:1420",
    channel: "chrome",
    viewport: { width: 1280, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    actionTimeout: 10_000,
  },
  webServer: {
    command:
      "npm run build -w @munchkin-multilang/ui && npm run dev --workspace @munchkin-multilang/manager -- --host 127.0.0.1 --port 1420 --strictPort",
    cwd: repoRoot,
    url: "http://127.0.0.1:1420",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
