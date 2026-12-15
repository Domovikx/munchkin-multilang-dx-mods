import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const projectBase = "/munchkin-multilang-dx-mods/";
const base = process.env.VITE_BASE ?? projectBase;
const externalUrl = process.env.SITE_E2E_URL;
const baseURL =
  externalUrl ??
  `http://127.0.0.1:4173${base.startsWith("/") ? base : `/${base}`}`;

/** Prefer the bundled Chromium; fall back to installed Chrome when needed. */
function detectChannel(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter((value): value is string => Boolean(value));
  return candidates.some((candidate) => fs.existsSync(candidate))
    ? "chrome"
    : undefined;
}

const channel = process.env.SITE_E2E_CHANNEL || detectChannel();

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(channel ? { channel } : {}),
  },
  ...(externalUrl
    ? {}
    : {
        webServer: {
          command:
            "node ../../scripts/site_data.mts --write && npx vite build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
          cwd: siteDir,
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 240_000,
          stdout: "pipe" as const,
          stderr: "pipe" as const,
        },
      }),
});
