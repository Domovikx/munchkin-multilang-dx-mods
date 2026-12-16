import { expect, test } from "@playwright/test";
import { SITE_DATA } from "../src/shared/config/site.generated";

const count = SITE_DATA.screenshots.length;

test.describe("screenshot carousel", () => {
  test("arrows, counter, thumbnails and keyboard navigate all screenshots", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.getByTestId("Screenshots");
    await section.scrollIntoViewIfNeeded();
    const counter = page.getByTestId("Screenshots--counter");
    await expect(counter).toHaveText(`1 / ${count}`);
    await expect(page.getByTestId("Screenshots--prev")).toBeDisabled();
    await expect(page.getByTestId("Screenshots--next")).toBeEnabled();

    await page.getByTestId("Screenshots--next").click();
    await expect(counter).toHaveText(`2 / ${count}`);
    await expect(page.getByTestId("Screenshots--prev")).toBeEnabled();

    const third = SITE_DATA.screenshots[2];
    if (!third) throw new Error("missing third screenshot");
    await page.getByTestId(`Screenshots--thumb-${third.id}`).click();
    await expect(counter).toHaveText(`3 / ${count}`);
    await expect(
      page.getByTestId(`Screenshots--thumb-${third.id}`),
    ).toHaveAttribute("aria-current", "true");

    await page.keyboard.press("End");
    await expect(counter).toHaveText(`${count} / ${count}`);
    await expect(page.getByTestId("Screenshots--next")).toBeDisabled();
    await page.keyboard.press("Home");
    await expect(counter).toHaveText(`1 / ${count}`);

    const images = await page
      .locator('[data-testid^="Screenshots--shot-"] img')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const img = node as HTMLImageElement;
          return {
            complete: img.complete,
            naturalWidth: img.naturalWidth,
            src: img.getAttribute("src") ?? "",
          };
        }),
      );
    expect(images).toHaveLength(count);
    for (const image of images) {
      expect(image.src).toMatch(/\/docs\/[a-z0-9-]+\.jpg$/);
      expect(image.naturalWidth).toBeGreaterThan(0);
    }
  });

  test("image opens a keyboard-accessible lightbox and restores focus", async ({
    page,
  }) => {
    await page.goto("/");
    const first = SITE_DATA.screenshots[0];
    if (!first) throw new Error("missing first screenshot");
    const opener = page.getByTestId(`Screenshots--open-${first.id}`);
    await opener.scrollIntoViewIfNeeded();
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByTestId("Screenshots--dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("Screenshots--lightbox-image")).toBeVisible();

    await page.getByTestId("Screenshots--lightbox-next").click();
    await expect(page.getByTestId("Screenshots--counter")).toHaveText(
      `2 / ${count}`,
    );
    await page.getByTestId("Screenshots--lightbox-prev").click();
    await expect(page.getByTestId("Screenshots--counter")).toHaveText(
      `1 / ${count}`,
    );

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
  });
});
