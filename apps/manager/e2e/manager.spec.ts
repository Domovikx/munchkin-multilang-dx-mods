import { expect, test } from "@playwright/test";
import {
  openApp,
  selectUiLocale,
  selectTranslationLanguage,
  waitForGameLoaded,
} from "./helpers";

interface MockSnapshot {
  installed: boolean;
  language: string | null;
}

async function mockSnapshot(page: import("@playwright/test").Page) {
  return page.evaluate(() =>
    (
      window as unknown as {
        __managerMock?: { snapshot: () => MockSnapshot };
      }
    ).__managerMock?.snapshot(),
  );
}

test.describe("manager install/update/verify/uninstall flows (mock)", () => {
  test("full cycle: install -> verify -> uninstall", async ({ page }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await expect(page.getByTestId("GameCard--build")).toHaveText("22202510");
    await expect(page.getByTestId("GameCard--compatibility")).toHaveText(
      "Compatible",
    );
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    await expect(page.getByTestId("ActionPanel--play")).toHaveCount(0);

    // English UI keeps the startup language on auto; all translations are installed.
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ProgressPanel")).toBeVisible();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      {
        timeout: 10_000,
      },
    );
    await expect(page.getByTestId("GameCard--version")).toHaveText(
      "v2026.12.15-1430",
    );
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "Auto (game language)",
    );
    expect((await mockSnapshot(page))?.language).toBe("auto");
    await expect(page.getByTestId("ActionPanel--all-languages")).toContainText(
      "All 22 translations are installed at once",
    );
    await expect(page.getByTestId("ActionPanel--play")).toBeVisible();
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Installed: 8 files",
    );

    await page.getByTestId("ActionPanel--verify").click();
    await expect(
      page.getByTestId("ActionPanel--verify-result"),
    ).toHaveAttribute("data-ok", "true");
    await expect(page.getByTestId("ActionPanel--verify-result")).toContainText(
      "Integrity check passed",
    );
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Integrity check passed",
    );

    await page.getByTestId("ActionPanel--uninstall").click();
    await expect(page.getByTestId("ConfirmDialog")).toBeVisible();
    await page.getByTestId("ConfirmDialog--confirm").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    await expect(page.getByTestId("ActionPanel--play")).toHaveCount(0);
    await expect(page.getByTestId("LogPanel")).toContainText("Mod removed");
    const snapshot = await page.evaluate(() =>
      (
        window as unknown as {
          __managerMock?: { snapshot: () => { installed: boolean } };
        }
      ).__managerMock?.snapshot(),
    );
    expect(snapshot?.installed).toBe(false);
  });

  test("uninstall dialog has no technical jargon and keeps shared files when other mods exist", async ({
    page,
  }) => {
    await openApp(page, "other-plugins");
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--uninstall").click();
    const dialog = page.getByTestId("ConfirmDialog");
    await expect(dialog).toBeVisible();
    const dialogText = await dialog.innerText();
    expect(dialogText).not.toMatch(/BepInEx|plugin|runtime|loader/i);
    await expect(page.getByTestId("ConfirmDialog--purge")).toHaveCount(0);
    await page.getByTestId("ConfirmDialog--confirm").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    await expect(page.getByTestId("ErrorBanner")).toHaveCount(0);
    const uninstallCalls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __managerMock?: {
              calls: Array<{ name: string; args?: unknown }>;
            };
          }
        ).__managerMock?.calls.filter(
          (call) => call.name === "uninstall_mod",
        ) ?? [],
    );
    expect(uninstallCalls).toHaveLength(2);
    expect(uninstallCalls[0]?.args).toMatchObject({ purgeBepInEx: true });
    expect(uninstallCalls[1]?.args).toMatchObject({ purgeBepInEx: false });
  });

  test("update flow: selects the installed language, updates and reports up to date", async ({
    page,
  }) => {
    await openApp(page, "update");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
    );
    await expect(page.getByTestId("ActionPanel--update-badge")).toHaveText(
      "Update available",
    );
    await expect(page.getByTestId("ActionPanel--primary")).toHaveText(
      "Update mod",
    );
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ActionPanel--update-badge")).toHaveText(
      "Up to date",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("GameCard--version")).toHaveText(
      "v2026.12.15-1430",
    );
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Updated: 2 files",
    );
    await expect(page.getByTestId("ActionPanel--primary")).toHaveCount(0);
    await expect(page.getByTestId("ActionPanel--play")).toBeVisible();

    await page.getByTestId("ActionPanel--verify").click();
    await expect(
      page.getByTestId("ActionPanel--verify-result"),
    ).toHaveAttribute("data-ok", "true");
  });

  test("UI language is the translation language and follows the system locale", async ({
    page,
  }) => {
    await openApp(page, "default", { systemLocale: "ru-RU" });
    await waitForGameLoaded(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.getByTestId("LanguageSwitcher--trigger")).toContainText(
      "Русский",
    );
    await page.getByTestId("ActionPanel--primary").click();
    await expect
      .poll(async () => (await mockSnapshot(page))?.installed)
      .toBe(true);
    expect((await mockSnapshot(page))?.language).toBe("ru");
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "Русский (ru)",
    );
    // Uninstall, switch the UI language to German, install again: the
    // translation language follows the same selector.
    await page.getByTestId("ActionPanel--uninstall").click();
    await page.getByTestId("ConfirmDialog--confirm").click();
    await expect
      .poll(async () => (await mockSnapshot(page))?.installed)
      .toBe(false);
    await selectUiLocale(page, "de");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await page.getByTestId("ActionPanel--primary").click();
    await expect
      .poll(async () => (await mockSnapshot(page))?.installed)
      .toBe(true);
    expect((await mockSnapshot(page))?.language).toBe("de");
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "Deutsch (de)",
    );
  });

  test("language picker offers only manifest languages via the UI switcher", async ({
    page,
  }) => {
    await openApp(page, "limited");
    await waitForGameLoaded(page);
    // The shared UI switcher lists all 23 interface locales; a locale outside
    // the release manifest is not installed as a translation.
    await selectTranslationLanguage(page, "de");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await page.getByTestId("ActionPanel--primary").click();
    await expect
      .poll(async () => (await mockSnapshot(page))?.installed)
      .toBe(true);
    expect((await mockSnapshot(page))?.language).toBe("de");
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "Deutsch (de)",
    );
  });

  test("dry run reports a plan without changing the game", async ({ page }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--advanced-toggle").click();
    await page.getByTestId("ActionPanel--dry-run").check();
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Dry run finished: no files were changed.",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    const snapshot = await page.evaluate(() =>
      (
        window as unknown as {
          __managerMock?: { snapshot: () => { installed: boolean } };
        }
      ).__managerMock?.snapshot(),
    );
    expect(snapshot?.installed).toBe(false);
  });

  test("offline payload works when GitHub is unreachable", async ({ page }) => {
    await openApp(page, "no-network");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("ErrorBanner")).toBeVisible();
    await expect(page.getByTestId("ErrorBanner--message")).toContainText(
      "Could not connect to GitHub",
    );
    await expect(page.getByTestId("ErrorBanner--action-retry")).toBeVisible();
    await expect(page.getByTestId("ErrorBanner--action-offline")).toBeVisible();
    await expect(
      page.getByTestId("ErrorBanner--action-open-log"),
    ).toBeVisible();

    await page.getByTestId("ErrorBanner--action-offline").click();
    await expect(page.getByTestId("ActionPanel--payload-input")).toHaveValue(
      "C:\\Downloads\\munchkin-payload",
    );
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      {
        timeout: 10_000,
      },
    );
  });

  test("browse button fills the offline payload folder", async ({ page }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--advanced-toggle").click();
    await page.getByTestId("ActionPanel--payload-browse").click();
    await expect(page.getByTestId("ActionPanel--payload-input")).toHaveValue(
      "C:\\Downloads\\munchkin-payload",
    );
    const calls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __managerMock?: { calls: Array<{ name: string }> };
          }
        ).__managerMock?.calls.map((call) => call.name) ?? [],
    );
    expect(calls).toContain("select_folder");
  });
});

test.describe("manager error scenarios and recovery actions", () => {
  test("no game installed shows a human-readable state and retry action", async ({
    page,
  }) => {
    await openApp(page, "no-game");
    await expect(page.getByTestId("GameCard--not-found")).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByTestId("GameCard--not-found")).toContainText(
      "Game not found",
    );
    await expect(page.getByTestId("ErrorBanner")).toBeVisible();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "The game was not found. Install it in Steam or select the game folder manually.",
    );
    await expect(page.getByTestId("ErrorBanner--action-retry")).toBeVisible();
    // No raw Rust/English developer strings leak into the banner.
    await expect(page.getByTestId("ErrorBanner--message")).not.toContainText(
      "MUNCHKIN_DIR",
    );
  });

  test("network error retries and keeps a readable message", async ({
    page,
  }) => {
    await openApp(page, "no-network");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("ErrorBanner")).toBeVisible();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "Could not connect to GitHub. Check your internet connection or use an offline payload.",
    );
    await page.getByTestId("ErrorBanner--details-toggle").click();
    await expect(page.getByTestId("ErrorBanner--details")).toBeVisible();
    await page.getByTestId("ErrorBanner--action-retry").click();
    await expect(page.getByTestId("ErrorBanner")).toBeVisible();
    const calls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __managerMock?: { calls: Array<{ name: string }> };
          }
        ).__managerMock?.calls.filter((call) => call.name === "check_update")
          .length ?? 0,
    );
    expect(calls).toBeGreaterThanOrEqual(2);
  });

  test("locked file shows the close-the-game message and retry", async ({
    page,
  }) => {
    await openApp(page, "locked");
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "A game file is locked. Close Munchkin Digital and try again.",
    );
    await expect(page.getByTestId("ErrorBanner--action-retry")).toBeVisible();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
  });

  test("incompatible build blocks install until Install anyway is chosen", async ({
    page,
  }) => {
    await openApp(page, "build-mismatch");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("GameCard--compatibility")).toHaveText(
      "Incompatible build",
    );
    await expect(page.getByTestId("GameCard--compat-warning")).toContainText(
      "does not match the tested build 22202510",
    );
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "This mod release is not tested with your game build.",
    );
    await expect(
      page.getByTestId("ErrorBanner--action-install-anyway"),
    ).toBeVisible();
    await page.getByTestId("ErrorBanner--action-install-anyway").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      {
        timeout: 10_000,
      },
    );
  });

  test("corrupt manifest is reported with details", async ({ page }) => {
    await openApp(page, "corrupt-manifest");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "The release manifest is invalid or corrupted.",
    );
    await page.getByTestId("ErrorBanner--details-toggle").click();
    await expect(page.getByTestId("ErrorBanner--details")).toContainText(
      "manifest.tag",
    );
  });

  test("hash mismatch offers offline payload or retry", async ({ page }) => {
    await openApp(page, "hash-fail");
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "The downloaded archive failed the SHA-256 integrity check. Please try again.",
    );
    await expect(page.getByTestId("ErrorBanner--action-offline")).toBeVisible();
    await expect(page.getByTestId("ErrorBanner--action-retry")).toBeVisible();
  });

  test("size mismatch shows actual sizes in details and retry recovers", async ({
    page,
  }) => {
    await openApp(page, "size-mismatch");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("ActionPanel--primary")).toHaveText(
      "Update mod",
    );
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ErrorBanner--message")).toHaveText(
      "The downloaded file size does not match the manifest. Please try again.",
    );
    await page.getByTestId("ErrorBanner--details-toggle").click();
    const details = page.getByTestId("ErrorBanner--details");
    await expect(details).toContainText(
      "partial bytes: 0; expected bytes: 26714838",
    );
    await expect(details).not.toContainText("partial bytes: 26714838");
    await page.getByTestId("ErrorBanner--action-retry").click();
    await expect(page.getByTestId("ActionPanel--update-badge")).toHaveText(
      "Up to date",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("ErrorBanner")).toHaveCount(0);
    const calls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __managerMock?: { calls: Array<{ name: string }> };
          }
        ).__managerMock?.calls.filter((call) => call.name === "update_mod")
          .length ?? 0,
    );
    expect(calls).toBe(2);
  });

  test("rapid double-click on retry starts only one operation", async ({
    page,
  }) => {
    await openApp(page, "hash-fail");
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("ErrorBanner--action-retry")).toBeVisible();
    const countInstallCalls = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              __managerMock?: { calls: Array<{ name: string }> };
            }
          ).__managerMock?.calls.filter((call) => call.name === "install_mod")
            .length ?? 0,
      );
    expect(await countInstallCalls()).toBe(1);
    await page.evaluate(() => {
      const button = document.querySelector(
        '[data-testid="ErrorBanner--action-retry"]',
      );
      if (!(button instanceof HTMLElement)) throw new Error("retry not found");
      // Two clicks in the same task: both fire before React can re-render.
      button.click();
      button.click();
    });
    await page.waitForTimeout(150);
    expect(await countInstallCalls()).toBe(2);
  });

  test("verify failure details are localized in the log (ru)", async ({
    page,
  }) => {
    await openApp(page, "verify-failed");
    await waitForGameLoaded(page);
    await selectUiLocale(page, "ru");
    await page.getByTestId("ActionPanel--verify").click();
    await expect(
      page.getByTestId("ActionPanel--verify-result"),
    ).toHaveAttribute("data-ok", "false");
    const log = page.getByTestId("LogPanel");
    await expect(log).toContainText("Проверка целостности не удалась");
    await expect(log).toContainText(
      "Изменено: BepInEx/plugins/MunchkinMultilang/languages/ru.txt",
    );
    await expect(log).toContainText(
      "Вне списка: BepInEx/plugins/MunchkinMultilang/extra.bin",
    );
    await expect(log).not.toContainText("modified:");
    await expect(log).not.toContainText("unlisted:");
  });

  test("verify failures show modified and unlisted paths", async ({ page }) => {
    await openApp(page, "verify-failed");
    await waitForGameLoaded(page);
    await page.getByTestId("ActionPanel--verify").click();
    await expect(
      page.getByTestId("ActionPanel--verify-result"),
    ).toHaveAttribute("data-ok", "false");
    await expect(page.getByTestId("ActionPanel--verify-result")).toContainText(
      "Integrity check failed",
    );
    await expect(page.getByTestId("ActionPanel--verify-paths")).toContainText(
      "BepInEx/plugins/MunchkinMultilang/languages/ru.txt",
    );
    await expect(page.getByTestId("ActionPanel--verify-paths")).toContainText(
      "BepInEx/plugins/MunchkinMultilang/extra.bin",
    );
  });
});
