import { expect, test } from "@playwright/test";
import { UI_LOCALES } from "@munchkin-multilang/ui/locales";
import { catalog } from "../src/shared/i18n/catalog";
import { openApp, selectUiLocale, waitForGameLoaded } from "./helpers";

test.describe("23-language UI guard", () => {
  test("switching all 23 languages translates visible text, sets lang/dir and persists", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);

    for (const entry of UI_LOCALES) {
      await selectUiLocale(page, entry.code);
      await expect(page.locator("html")).toHaveAttribute("lang", entry.code);
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        entry.code === "he" ? "rtl" : "ltr",
      );
      await expect(page.getByTestId("LanguageSwitcher--trigger")).toContainText(
        entry.nativeLabel,
      );

      const expectedSubtitle = catalog.t(entry.code, "Fan translation manager");
      const expectedInstall = catalog.t(entry.code, "Install mod");
      const body = await page.locator("body").innerText();
      expect(body, `${entry.code} subtitle`).toContain(expectedSubtitle);
      expect(body, `${entry.code} install button`).toContain(expectedInstall);
      expect(body).not.toMatch(/\{[A-Za-z_]+\}/);
      expect(body).not.toContain("undefined");
      expect(body).not.toContain("ActionPanel--");
      if (entry.code !== "en") {
        if (expectedInstall !== "Install mod") {
          expect(body, `${entry.code} raw English key`).not.toContain(
            "Install mod",
          );
        }
        const expectedVerify = catalog.t(entry.code, "Verify integrity");
        expect(body).toContain(expectedVerify);
      }
      const stored = await page.evaluate(() =>
        window.localStorage.getItem("mlx.manager.locale"),
      );
      expect(stored).toBe(entry.code);
    }
  });

  test("selected language survives a reload", async ({ page }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await selectUiLocale(page, "ja");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await page.reload();
    await waitForGameLoaded(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByTestId("LanguageSwitcher--trigger")).toContainText(
      "日本語",
    );
    const stored = await page.evaluate(() =>
      window.localStorage.getItem("mlx.manager.locale"),
    );
    expect(stored).toBe("ja");
  });

  test("system locale is auto-detected with en fallback when nothing is stored", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await openApp(page, "default", { systemLocale: "de-DE" });
    await waitForGameLoaded(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page.getByTestId("LanguageSwitcher--trigger")).toContainText(
      "Deutsch",
    );
    const stored = await page.evaluate(() =>
      window.localStorage.getItem("mlx.manager.locale"),
    );
    expect(stored).toBeNull();
    await context.close();

    const fallbackContext = await browser.newContext();
    const fallbackPage = await fallbackContext.newPage();
    await openApp(fallbackPage, "default", { systemLocale: "xx-YY" });
    await waitForGameLoaded(fallbackPage);
    await expect(fallbackPage.locator("html")).toHaveAttribute("lang", "en");
    await fallbackContext.close();
  });

  test("stored locale wins over the system locale", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      if (!window.localStorage.getItem("mlx.manager.locale")) {
        window.localStorage.setItem("mlx.manager.locale", "pl");
      }
    });
    const page = await context.newPage();
    await openApp(page, "default", { systemLocale: "de-DE" });
    await waitForGameLoaded(page);
    await expect(page.locator("html")).toHaveAttribute("lang", "pl");
    await context.close();
  });
});
