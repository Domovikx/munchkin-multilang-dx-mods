import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  SHOTS_DIR,
  ensureShotsDir,
  openApp,
  selectUiLocale,
  waitForGameLoaded,
} from "./helpers";

const WIDTHS = [
  { name: "800", width: 800, height: 600 },
  { name: "1400", width: 1400, height: 900 },
] as const;

async function expectNoHorizontalOverflow(
  page: import("@playwright/test").Page,
) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `horizontal overflow ${overflow.scrollWidth} > ${overflow.clientWidth}`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

test.describe("layout, responsive and reduced motion", () => {
  for (const viewport of WIDTHS) {
    test(`no horizontal overflow at ${viewport.name}px across screens`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await openApp(page);
      await waitForGameLoaded(page);
      await expectNoHorizontalOverflow(page);

      await page.getByTestId("ActionPanel--advanced-toggle").click();
      await page.getByTestId("ActionPanel--dry-run").check();
      await page.getByTestId("ActionPanel--primary").click();
      await expect(page.getByTestId("LogPanel")).toContainText(
        "Dry run finished",
        { timeout: 10_000 },
      );
      await expectNoHorizontalOverflow(page);

      await openApp(page, "no-network");
      await waitForGameLoaded(page);
      await expect(page.getByTestId("ErrorBanner")).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await openApp(page, "update");
      await waitForGameLoaded(page);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("language menu stays inside the viewport at 800px", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 600 });
    await openApp(page);
    await waitForGameLoaded(page);
    await page.getByTestId("LanguageSwitcher--trigger").click();
    const box = await page.getByTestId("LanguageSwitcher--menu").boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(801);
    }
    await expectNoHorizontalOverflow(page);
  });

  test("default 1040x760 window shows all install controls without scrolling", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1040, height: 760 });
    await openApp(page);
    await waitForGameLoaded(page);
    const state = await page.evaluate(() => {
      const ids = [
        "ActionPanel--primary",
        "ActionPanel--check-update",
        "ActionPanel--verify",
        "ActionPanel--uninstall",
        "ActionPanel--open-log",
        "ActionPanel--advanced-toggle",
        "LanguageSwitcher--trigger",
      ];
      const boxes: Record<string, { top: number; bottom: number }> = {};
      for (const id of ids) {
        const rect = document
          .querySelector(`[data-testid="${id}"]`)
          ?.getBoundingClientRect();
        boxes[id] = rect
          ? { top: rect.top, bottom: rect.bottom }
          : { top: -1, bottom: 99999 };
      }
      const action = document
        .querySelector('[data-testid="ActionPanel"]')
        ?.getBoundingClientRect();
      const game = document
        .querySelector('[data-testid="GameCard"]')
        ?.getBoundingClientRect();
      return {
        boxes,
        innerHeight: window.innerHeight,
        actionTop: action?.top ?? 99999,
        gameTop: game?.top ?? -1,
        scrollY: window.scrollY,
      };
    });
    expect(state.scrollY).toBe(0);
    expect(state.innerHeight).toBe(760);
    for (const [id, box] of Object.entries(state.boxes)) {
      expect(box.top, `${id} top`).toBeGreaterThanOrEqual(0);
      expect(box.bottom, `${id} bottom`).toBeLessThanOrEqual(760);
    }
    // Installation comes before secondary game details.
    expect(state.actionTop).toBeLessThan(state.gameTop);
  });

  test("tap targets are at least 40px and reduced motion is honoured", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openApp(page);
    await waitForGameLoaded(page);
    for (const testId of [
      "LanguageSwitcher--trigger",
      "ActionPanel--primary",
      "ActionPanel--verify",
      "ActionPanel--uninstall",
      "GameCard--refresh",
    ]) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box, testId).not.toBeNull();
      if (box)
        expect(box.height, `${testId} height`).toBeGreaterThanOrEqual(39.5);
    }
    const durations = await page
      .getByTestId("ActionPanel--primary")
      .evaluate((element) => {
        const style = window.getComputedStyle(element);
        return {
          transition: style.transitionDuration,
          animation: style.animationDuration,
        };
      });
    const toMs = (value: string): number => {
      const first = value.split(",")[0]?.trim() ?? "0s";
      const numeric = Number.parseFloat(first);
      if (Number.isNaN(numeric)) return 0;
      return first.endsWith("ms") ? numeric : numeric * 1000;
    };
    expect(toMs(durations.transition)).toBeLessThanOrEqual(1);
    expect(toMs(durations.animation)).toBeLessThanOrEqual(1);
  });

  test("RTL log entries keep the accent strip at the inline start", async ({
    page,
  }) => {
    await openApp(page, "installed");
    await waitForGameLoaded(page);
    await selectUiLocale(page, "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const entry = page.locator('[data-testid^="LogPanel--entry-"]').first();
    const sides = await entry.evaluate((element) => {
      const style = window.getComputedStyle(element);
      return { left: style.borderLeftColor, right: style.borderRightColor };
    });
    expect(sides.right).not.toBe(sides.left);
  });

  test("error banner details toggle uses theme styling, not the browser default button", async ({
    page,
  }) => {
    await openApp(page, "no-network");
    await waitForGameLoaded(page);
    const background = await page
      .getByTestId("ErrorBanner--details-toggle")
      .evaluate((element) => window.getComputedStyle(element).backgroundColor);
    // Default UA button background is an opaque gray (rgb(107, 107, 107)).
    expect(background).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  });

  test("visual review screenshots (3 screens x en/ru/he x 2 widths)", async ({
    browser,
  }) => {
    ensureShotsDir();
    const shots = [
      { screen: "default", scenario: "default" },
      { screen: "installed", scenario: "installed" },
      { screen: "network-error", scenario: "no-network" },
    ];
    const langs = ["en", "ru", "he"] as const;
    for (const width of [800, 1400]) {
      for (const shot of shots) {
        for (const lang of langs) {
          // Fresh context per shot: localStorage must not leak the locale
          // between screenshots (an "en" shot must really be English).
          const context = await browser.newContext({
            viewport: { width, height: width === 800 ? 600 : 900 },
          });
          const page = await context.newPage();
          await openApp(page, shot.scenario);
          await waitForGameLoaded(page);
          if (lang !== "en") {
            await selectUiLocale(page, lang);
            await expect(page.locator("html")).toHaveAttribute("lang", lang);
          }
          await expectNoHorizontalOverflow(page);
          await page.screenshot({
            path: path.join(SHOTS_DIR, `${shot.screen}-${lang}-${width}.png`),
            fullPage: true,
          });
          await context.close();
        }
      }
    }
  });
});
