import { expect, test } from "@playwright/test";
import { LOCALE_CODES } from "@munchkin-multilang/ui/locales";
import { openApp, waitForGameLoaded } from "./helpers";

test.describe("manager DOM structure guards", () => {
  test("root panels exist with ROOT-based test ids and every control is addressable", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);

    for (const root of [
      "ManagerApp",
      "TopBar",
      "LanguageSwitcher",
      "GameCard",
      "ActionPanel",
      "LogPanel",
    ]) {
      await expect(page.getByTestId(root)).toBeVisible();
    }
    await expect(page.getByTestId("LanguageGrid")).toHaveCount(0);
    await expect(page.getByTestId("TopBar")).toContainText("DomovikX");

    const untaggedControls = await page.evaluate(() =>
      Array.from(document.querySelectorAll("button, input"))
        .map((element) => ({
          tag: element.tagName,
          text: (element.textContent ?? "").trim().slice(0, 40),
          testId: element.getAttribute("data-testid"),
        }))
        .filter((item) => !item.testId),
    );
    expect(untaggedControls).toEqual([]);

    const ids = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-testid]")).map(
        (element) => element.getAttribute("data-testid") ?? "",
      ),
    );
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) {
      expect(id.trim().length, "data-testid must not be empty").toBeGreaterThan(
        0,
      );
      expect(id).not.toMatch(/\s/);
      if (id.includes("--")) {
        const [root, part] = id.split("--");
        expect(root).toMatch(/^[A-Z]/);
        expect((part ?? "").length).toBeGreaterThan(0);
      }
    }
  });

  test("language switcher shows 23 registry locales with local SVG flags", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await expect(page.getByTestId("LanguageSwitcher--menu")).toBeVisible();
    const options = page.locator('[data-testid^="LanguageSwitcher--option-"]');
    await expect(options).toHaveCount(23);
    const codes = await options.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-locale") ?? ""),
    );
    expect(codes).toEqual([...LOCALE_CODES]);

    const images = await page
      .locator('[data-testid="LanguageSwitcher--menu"] img')
      .evaluateAll((elements) =>
        elements.map((element) => {
          const image = element as HTMLImageElement;
          return {
            alt: image.getAttribute("alt"),
            src: image.getAttribute("src") ?? "",
            complete: image.complete,
            width: image.naturalWidth,
          };
        }),
      );
    expect(images).toHaveLength(23);
    for (const image of images) {
      expect(image.alt).toBe("");
      expect(image.src).toMatch(/\.svg(\?|$)|^data:image\/svg/);
      expect(image.complete).toBe(true);
      expect(image.width).toBeGreaterThan(0);
    }
  });

  test("language menu closes on outside click and marks the selected option", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await expect(
      page.getByTestId("LanguageSwitcher--option-en"),
    ).toHaveAttribute("aria-selected", "true");
    await page.getByTestId("GameCard").click({ position: { x: 10, y: 10 } });
    await expect(page.getByTestId("LanguageSwitcher--menu")).toHaveCount(0);
  });
});
