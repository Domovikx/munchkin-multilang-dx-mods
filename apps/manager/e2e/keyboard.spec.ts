import { expect, test } from "@playwright/test";
import { openApp, waitForGameLoaded } from "./helpers";

test.describe("keyboard and focus behaviour", () => {
  test("language menu supports Enter, arrows, Escape and returns focus", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    const trigger = page.getByTestId("LanguageSwitcher--trigger");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("LanguageSwitcher--menu")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-locale",
            ) ?? null,
        ),
      )
      .toBe("en");

    await page.keyboard.press("ArrowDown");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-locale",
            ) ?? null,
        ),
      )
      .toBe("zh-CN");
    await page.keyboard.press("ArrowDown");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-locale",
            ) ?? null,
        ),
      )
      .toBe("ru");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.getByTestId("LanguageSwitcher--menu")).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-testid",
            ) ?? null,
        ),
      )
      .toBe("LanguageSwitcher--trigger");

    await page.keyboard.press("Enter");
    await expect(page.getByTestId("LanguageSwitcher--menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("LanguageSwitcher--menu")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-testid",
            ) ?? null,
        ),
      )
      .toBe("LanguageSwitcher--trigger");
  });

  test("Tab reaches controls and shows a visible focus ring", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    let reached = false;
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press("Tab");
      const testId = await page.evaluate(
        () =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "data-testid",
          ) ?? "",
      );
      if (testId === "LanguageSwitcher--trigger") {
        reached = true;
        break;
      }
    }
    expect(reached).toBe(true);
    const outline = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement;
      const style = window.getComputedStyle(element);
      return { style: style.outlineStyle, width: style.outlineWidth };
    });
    expect(outline.style).toBe("solid");
    expect(outline.width).not.toBe("0px");
  });

  test("uninstall dialog traps Tab, closes on Escape and restores focus", async ({
    page,
  }) => {
    await openApp(page, "installed");
    await waitForGameLoaded(page);
    const uninstall = page.getByTestId("ActionPanel--uninstall");
    await uninstall.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByTestId("ConfirmDialog");
    await expect(dialog).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-testid",
            ) ?? "",
        ),
      )
      .toBe("ConfirmDialog--cancel");

    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "data-testid",
          ) ?? "",
      ),
    ).toBe("ConfirmDialog--confirm");
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "data-testid",
          ) ?? "",
      ),
    ).toBe("ConfirmDialog--purge");
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "data-testid",
          ) ?? "",
      ),
    ).toBe("ConfirmDialog--cancel");

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.activeElement as HTMLElement | null)?.getAttribute(
              "data-testid",
            ) ?? "",
        ),
      )
      .toBe("ActionPanel--uninstall");
  });
});
