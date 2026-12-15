import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

export const E2E_DIR = path.dirname(fileURLToPath(import.meta.url));
export const MANAGER_DIR = path.resolve(E2E_DIR, "..");
export const REPO_ROOT = path.resolve(MANAGER_DIR, "..", "..");
export const SRC_DIR = path.join(MANAGER_DIR, "src");
export const SHOTS_DIR = path.join(REPO_ROOT, "tmp", "e2e", "manager", "shots");

export function ensureShotsDir(): void {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
}

export function urlFor(
  scenario?: string,
  extra: Readonly<Record<string, string>> = {},
): string {
  const params = new URLSearchParams();
  if (scenario && scenario !== "default") params.set("scenario", scenario);
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export async function openApp(
  page: Page,
  scenario?: string,
  extra: Readonly<Record<string, string>> = {},
): Promise<void> {
  await page.goto(urlFor(scenario, extra));
}

export async function waitForGameLoaded(page: Page): Promise<void> {
  await page
    .locator('[data-testid="GameCard--path"]')
    .waitFor({ state: "visible", timeout: 15_000 });
}

export async function selectUiLocale(
  page: Page,
  locale: string,
): Promise<void> {
  await page.locator('[data-testid="LanguageSwitcher--trigger"]').click();
  await page
    .locator(`[data-testid="LanguageSwitcher--option-${locale}"]`)
    .click();
}

export async function selectTranslationLanguage(
  page: Page,
  code: string,
): Promise<void> {
  await page.locator(`[data-testid="LanguageGrid--option-${code}"]`).click();
  await page
    .locator(`[data-testid="LanguageGrid--option-${code}"]`)
    .waitFor({ state: "visible" });
}
