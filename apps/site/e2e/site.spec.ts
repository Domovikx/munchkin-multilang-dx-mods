import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { SITE_DATA } from "../src/shared/config/site.generated";
import type { SiteData, SiteRelease } from "../src/shared/config/site.types";
import { formatFileSize } from "../src/shared/lib/format";

const siteDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repoRoot = path.resolve(siteDir, "..", "..");
const shotsDir = path.join(repoRoot, "tmp", "e2e", "site");
const SITE_URL =
  process.env.SITE_E2E_URL ??
  `http://127.0.0.1:4173${process.env.VITE_BASE ?? "/munchkin-multilang-dx-mods/"}`;
const SITE_ORIGIN = new URL(SITE_URL).origin;

test.use({ locale: "en-US" });

function noRelease(): SiteData {
  return { ...SITE_DATA, release: null };
}

function manifestFixture(): SiteRelease {
  const tag = "v2026.12.15-1430";
  const version = "2026.12.15-t1430";
  const repo = SITE_DATA.repo.url;
  return {
    tag,
    version,
    date: "2026-12-15T14:30:00Z",
    pageUrl: `${repo}/releases/tag/${tag}`,
    notes: "fixture release",
    manager: {
      asset: `MunchkinMultilang-Manager-${tag}.exe`,
      version,
      url: `${repo}/releases/download/${tag}/MunchkinMultilang-Manager-${tag}.exe`,
      size: 12_345_678,
    },
    archive: {
      name: "main.7z",
      url: `${repo}/releases/download/${tag}/main.7z`,
      size: 98_765_432,
      sha256: "a".repeat(64),
    },
    manifestUrl: `${repo}/releases/download/${tag}/manifest.json`,
    checksumsUrl: `${repo}/releases/download/${tag}/SHA256SUMS.txt`,
    languages: [],
    gameBuildMin: "22202510",
    gameBuildMax: "22202510",
  };
}

test.describe("landing shell", () => {
  test("loads without external requests or 404s and keeps images local", async ({
    page,
  }) => {
    const external: string[] = [];
    const failed: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (url.startsWith("data:") || url.startsWith("blob:")) return;
      if (new URL(url).origin !== SITE_ORIGIN) {
        external.push(url);
      }
    });
    page.on("response", (response) => {
      if (response.status() >= 400)
        failed.push(`${response.status()} ${response.url()}`);
    });

    await page.addInitScript((data) => {
      window.__SITE_DATA_OVERRIDE__ = data;
    }, noRelease());
    await page.goto("/");
    await expect(page.getByTestId("Hero--title")).toBeVisible();

    await page.evaluate(async () => {
      document.documentElement.style.scrollBehavior = "auto";
      for (const img of document.images) {
        (img as HTMLImageElement).loading = "eager";
        void img.decode?.().catch(() => undefined);
      }
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise((resolve) => setTimeout(resolve, 400));
      await Promise.all(
        [...document.images].map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
              }),
        ),
      );
      window.scrollTo(0, 0);
    });

    const brokenImages = await page.evaluate(() =>
      [...document.images]
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.src),
    );
    expect(brokenImages).toEqual([]);
    expect(failed).toEqual([]);
    expect(external).toEqual([]);

    const urls = await page.evaluate(() =>
      [
        ...document.querySelectorAll<HTMLElement>(
          "script[src], link[href], img[src]",
        ),
      ].map(
        (node) => node.getAttribute("src") ?? node.getAttribute("href") ?? "",
      ),
    );
    for (const url of urls) {
      expect(url).not.toMatch(/fonts\.googleapis|cdn\.|unpkg|jsdelivr/i);
    }
  });

  test("no release: honest coming-soon state without broken download links", async ({
    page,
  }) => {
    await page.addInitScript((data) => {
      window.__SITE_DATA_OVERRIDE__ = data;
    }, noRelease());
    await page.goto("/");

    await expect(page.getByTestId("Download--coming-soon")).toBeVisible();
    await expect(page.getByTestId("Download--release")).toHaveCount(0);
    await expect(page.getByTestId("Download--coming-soon")).toContainText(
      "Coming soon",
    );
    const hrefs = await page
      .locator('a[href*="/releases/download/"]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
    expect(hrefs).toEqual([]);
    await expect(page.getByTestId("Hero--download")).toHaveAttribute(
      "href",
      "#download",
    );
    await expect(page.getByTestId("Hero--manager-install")).toHaveCount(0);
    await expect(page.getByTestId("Hero--manual-install")).toHaveCount(0);
    await expect(page.getByTestId("Download--watch-releases")).toHaveAttribute(
      "href",
      SITE_DATA.links.releases,
    );
  });

  test("manifest fixture: version, sizes and release links match the manifest", async ({
    page,
  }) => {
    const release = manifestFixture();
    const data: SiteData = { ...SITE_DATA, release };
    await page.addInitScript((override) => {
      window.__SITE_DATA_OVERRIDE__ = override;
    }, data);
    await page.goto("/");

    await expect(page.getByTestId("Download--release")).toBeVisible();
    await expect(page.getByTestId("Download--manager-link")).toHaveAttribute(
      "href",
      release.manager.url,
    );
    await expect(page.getByTestId("Download--archive-link")).toHaveAttribute(
      "href",
      release.archive.url,
    );
    await expect(page.getByTestId("Download--manifest")).toHaveAttribute(
      "href",
      release.manifestUrl,
    );
    await expect(page.getByTestId("Download--checksums")).toHaveAttribute(
      "href",
      release.checksumsUrl,
    );
    await expect(page.getByTestId("Hero--download")).toHaveCount(0);
    await expect(page.getByTestId("Hero--manager-download")).toHaveAttribute(
      "href",
      release.manager.url,
    );
    await expect(page.getByTestId("Hero--manager-download")).toContainText(
      "Download the manager",
    );
    await expect(page.getByTestId("Hero--manager-install")).toContainText(
      "Install translation",
    );
    await expect(page.getByTestId("Hero--manager-download")).not.toContainText(
      "1. Download",
    );
    await expect(page.getByTestId("Hero--manager-install")).not.toContainText(
      "2. Install",
    );
    await expect(page.getByTestId("Download--manager-link")).toContainText(
      "Download the manager",
    );
    await expect(page.getByTestId("Download--manager-install")).toContainText(
      "Install translation",
    );
    await expect(page.getByTestId("Download--manager-link")).not.toContainText(
      "1. Download",
    );
    await expect(
      page.getByTestId("Download--manager-install"),
    ).not.toContainText("2. Install");
    const flowOrder = await page.evaluate(() => {
      const rect = (id: string) => {
        const node = document.querySelector(`[data-testid="${id}"]`);
        return node ? node.getBoundingClientRect() : null;
      };
      const stepOf = (id: string) =>
        document
          .querySelector(`[data-testid="${id}"]`)
          ?.getAttribute("data-step") ?? null;
      const heroFirst = rect("Hero--manager-download");
      const heroSecond = rect("Hero--manager-install");
      const cardFirst = rect("Download--manager-link");
      const cardSecond = rect("Download--manager-install");
      return {
        heroSteps: [
          stepOf("Hero--manager-download"),
          stepOf("Hero--manager-install"),
        ],
        cardSteps: [
          stepOf("Download--manager-link"),
          stepOf("Download--manager-install"),
        ],
        heroTopOrder:
          heroFirst && heroSecond ? heroFirst.top < heroSecond.top : false,
        heroStartAligned:
          heroFirst && heroSecond
            ? Math.abs(heroFirst.left - heroSecond.left) <= 1
            : false,
        cardTopOrder:
          cardFirst && cardSecond ? cardFirst.top < cardSecond.top : false,
        cardStartAligned:
          cardFirst && cardSecond
            ? Math.abs(cardFirst.left - cardSecond.left) <= 1
            : false,
      };
    });
    expect(flowOrder.heroSteps).toEqual(["1", "2"]);
    expect(flowOrder.cardSteps).toEqual(["1", "2"]);
    expect(flowOrder.heroTopOrder).toBe(true);
    expect(flowOrder.heroStartAligned).toBe(true);
    expect(flowOrder.cardTopOrder).toBe(true);
    expect(flowOrder.cardStartAligned).toBe(true);
    await expect(page.getByTestId("Hero--manager-install")).toHaveAttribute(
      "href",
      "munchkin-multilang://install",
    );
    await expect(page.getByTestId("Hero--manager-install-hint")).toContainText(
      "Run the downloaded manager once — after that this button opens it and starts the install.",
    );
    await expect(page.getByTestId("Hero--manual-install")).toHaveAttribute(
      "href",
      "#download",
    );
    await expect(page.getByTestId("Download--manager-install")).toHaveAttribute(
      "href",
      "munchkin-multilang://install",
    );
    await expect(
      page.getByTestId("Download--manager-install-hint"),
    ).toContainText(
      "Run the downloaded manager once — after that this button opens it and starts the install.",
    );
    await expect(page.getByTestId("Download--manager-uninstall")).toHaveCount(
      0,
    );
    const verify = page.getByTestId("Download--verify");
    await expect(verify.locator("summary")).toContainText("Verify download");
    await expect(page.getByTestId("Download--manifest")).not.toBeVisible();
    await verify.locator("summary").click();
    await expect(page.getByTestId("Download--manifest")).toBeVisible();
    await expect(page.getByTestId("Download--checksums")).toBeVisible();
    await expect(page.getByTestId("Download--archive-link")).toContainText(
      "Download main.7z",
    );
    const guide = page.getByTestId("Download--guide");
    await expect(guide).toBeVisible();
    await expect(guide).toContainText("How to install manually");
    await expect(page.getByTestId("Download--guide-path")).toContainText(
      "steamapps\\common\\Munchkin Digital\\",
    );
    await expect(guide).toContainText("BepInEx\\");
    await expect(guide).toContainText("Munchkin.exe");
    await expect(guide).toContainText("doorstop_config.ini");

    const panelText = await page.getByTestId("Download--release").innerText();
    expect(panelText).toContain(release.tag);
    expect(panelText).toContain("Portable .exe");
    expect(panelText).toContain("Manager for Windows");
    expect(panelText).toContain("Manual install");
    expect(panelText.toLowerCase()).not.toContain("one-click");
    await expect(page.getByTestId("Download")).not.toContainText("one click");
    expect(panelText).toContain(
      formatFileSize("en", release.manager.size ?? 0),
    );
    expect(panelText).toContain(formatFileSize("en", release.archive.size));
    expect(panelText).toContain(release.archive.sha256);

    await page.getByTestId("Faq--trigger-13").click();
    const uninstall = page.getByTestId("Faq--uninstall");
    await expect(uninstall).toBeVisible();
    await expect(uninstall).toHaveAttribute(
      "href",
      "munchkin-multilang://uninstall",
    );
    await expect(uninstall).toContainText("Remove mod via manager");
    await expect(page.getByTestId("Download--coming-soon")).toHaveCount(0);
  });

  test("Hero and Download offer explicit manager download and deep-link step 2 instruction", async ({
    page,
  }) => {
    const release = manifestFixture();
    const fallbackUrl = `${SITE_ORIGIN}/fake-manager.exe`;
    const data: SiteData = {
      ...SITE_DATA,
      release: {
        ...release,
        manager: { ...release.manager, url: fallbackUrl },
      },
    };
    await page.route("**/fake-manager.exe", (route) =>
      route.fulfill({
        status: 200,
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="${release.manager.asset}"`,
        },
        body: "MZ fake manager",
      }),
    );
    await page.addInitScript((override) => {
      window.__SITE_DATA_OVERRIDE__ = override;
    }, data);
    await page.goto("/");
    await expect(page.getByTestId("Hero--manager-download")).toBeVisible();
    await expect(page.getByTestId("Hero--manager-download-status")).toHaveCount(
      0,
    );
    await expect(page.getByTestId("Hero--manager-install")).toHaveAttribute(
      "href",
      "munchkin-multilang://install",
    );
    await expect(page.getByTestId("Download--manager-install")).toHaveAttribute(
      "href",
      "munchkin-multilang://install",
    );
    const step2Hint =
      "Run the downloaded manager once — after that this button opens it and starts the install.";
    await expect(page.getByTestId("Hero--manager-install-hint")).toHaveText(
      step2Hint,
    );
    await expect(page.getByTestId("Download--manager-install-hint")).toHaveText(
      step2Hint,
    );
    await expect(page.getByTestId("Hero--manager-install")).not.toHaveAttribute(
      "download",
      /.+/,
    );
    await expect(
      page.getByTestId("Download--manager-install"),
    ).not.toHaveAttribute("download", /.+/);
    const downloads: unknown[] = [];
    page.on("download", (download) => downloads.push(download));
    const downloadPromise = page.waitForEvent("download", { timeout: 6000 });
    await page.getByTestId("Hero--manager-download").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(release.manager.asset);
    expect(downloads).toHaveLength(1);
  });

  test("step 2 gives immediate feedback and fallback guidance when the manager does not open", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.addEventListener(
        "click",
        (event) => {
          const target = event.target as Element | null;
          if (
            target?.closest?.(
              'a[data-step="2"], a[data-testid="Faq--uninstall"]',
            )
          ) {
            event.preventDefault();
          }
        },
        true,
      );
    });
    await page.goto("/");
    const install = page.getByTestId("Hero--manager-install");
    const download = page.getByTestId("Hero--manager-download");
    const status = page.getByTestId("Hero--manager-install-status");
    const openingText =
      "Opening the manager… If the browser asks for confirmation, choose “Open”.";
    const fallbackText =
      "Nothing opened? Click “Download the manager” (step 1), run the downloaded file once, then click this button again. You can also install from the manager window itself.";

    await expect(status).toHaveText("");
    await expect(status).toHaveAttribute("role", "status");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await expect(download).not.toHaveAttribute("data-attention", "true");
    await expect(install).toHaveAttribute(
      "aria-describedby",
      "Hero--manager-install-hint Hero--manager-install-status",
    );

    await install.click();
    // Immediate feedback on press (well before the timeout).
    await expect(status).toHaveText(openingText, { timeout: 500 });
    await expect(download).not.toHaveAttribute("data-attention", "true");
    await expect(status).toHaveText(fallbackText, { timeout: 4000 });
    await expect(download).toHaveAttribute("data-attention", "true");
    await expect(download).toHaveAttribute("download", /.+/);

    // Repeat click restarts the attempt: opening status, then fallback again.
    await install.click();
    await expect(status).toHaveText(openingText, { timeout: 500 });
    await expect(status).toHaveText(fallbackText, { timeout: 4000 });

    // Nothing is persisted; reload returns to the clean idle state.
    await page.reload();
    await expect(page.getByTestId("Hero--manager-install-status")).toHaveText(
      "",
    );
    await expect(
      page.getByTestId("Hero--manager-download"),
    ).not.toHaveAttribute("data-attention", "true");
  });

  test("step 2 fallback handles blur/focus return, keyboard, locale reset and FAQ uninstall", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.addEventListener(
        "click",
        (event) => {
          const target = event.target as Element | null;
          if (
            target?.closest?.(
              'a[data-step="2"], a[data-testid="Faq--uninstall"]',
            )
          ) {
            event.preventDefault();
          }
        },
        true,
      );
    });
    await page.goto("/");
    const install = page.getByTestId("Hero--manager-install");
    const status = page.getByTestId("Hero--manager-install-status");
    const openingText =
      "Opening the manager… If the browser asks for confirmation, choose “Open”.";
    const fallbackText =
      "Nothing opened? Click “Download the manager” (step 1), run the downloaded file once, then click this button again. You can also install from the manager window itself.";

    // Focus left the page (e.g. browser prompt / manager window): the timer
    // is cancelled, and a quick or long return to the page shows fallback.
    await install.click();
    await expect(status).toHaveText(openingText, { timeout: 500 });
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.waitForTimeout(1800);
    await expect(status).toHaveText(openingText);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(status).toHaveText(fallbackText);

    // Focus return after a long absence still shows fallback (not idle).
    await install.click();
    await expect(status).toHaveText(openingText, { timeout: 500 });
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 60_000;
      window.dispatchEvent(new Event("focus"));
      Date.now = now;
    });
    await expect(status).toHaveText(fallbackText);

    // Keyboard activation works the same way; switching locale resets state.
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-ru").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(status).toHaveText("");
    await install.focus();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText(
      "Открываем менеджер… Если браузер спросит подтверждение, нажмите «Открыть».",
      { timeout: 500 },
    );
    await expect(status).toHaveText(
      "Ничего не открылось? Нажмите «Скачать менеджер» (шаг 1), один раз запустите скачанный файл и снова нажмите эту кнопку. Установку можно запустить и в самом окне менеджера.",
      { timeout: 4000 },
    );
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-en").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(status).toHaveText("");

    // The FAQ uninstall deep link gets the same feedback on a clean machine.
    await page.getByTestId("Faq--trigger-13").click();
    const uninstall = page.getByTestId("Faq--uninstall");
    const uninstallStatus = page.getByTestId("Faq--uninstall-status");
    await expect(uninstallStatus).toHaveText("");
    await uninstall.click();
    await expect(uninstallStatus).toHaveText(openingText, { timeout: 500 });
    await expect(uninstallStatus).toHaveText(fallbackText, { timeout: 4000 });
  });

  test("step 2 feedback fits a 320 px screen across locales and RTL", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      document.addEventListener(
        "click",
        (event) => {
          const target = event.target as Element | null;
          if (target?.closest?.('a[data-step="2"]')) event.preventDefault();
        },
        true,
      );
    });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const status = page.getByTestId("Hero--manager-install-status");
    for (const code of ["ru", "de", "he", "ja"] as const) {
      await page.getByTestId("LanguageSwitcher--trigger").click();
      await page.getByTestId(`LanguageSwitcher--option-${code}`).click();
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await page.getByTestId("Hero--manager-install").click();
      await expect(status).not.toHaveText("", { timeout: 500 });
      await page.waitForTimeout(1700);
      await expect
        .poll(
          () =>
            page.evaluate(
              () => document.documentElement.scrollWidth - window.innerWidth,
            ),
          { timeout: 4000 },
        )
        .toBeLessThanOrEqual(1);
      const box = await status.boundingBox();
      expect(box, code).not.toBeNull();
      if (box) {
        expect(box.x, code).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width, code).toBeLessThanOrEqual(321);
        expect(box.height, code).toBeGreaterThan(20);
      }
    }
  });

  test("manager download stays a normal unrestricted link without persisted state", async ({
    page,
  }) => {
    const release = manifestFixture();
    const fallbackUrl = `${SITE_ORIGIN}/fake-manager.exe`;
    const data: SiteData = {
      ...SITE_DATA,
      release: {
        ...release,
        manager: { ...release.manager, url: fallbackUrl },
      },
    };
    await page.route("**/fake-manager.exe", (route) =>
      route.fulfill({
        status: 200,
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="${release.manager.asset}"`,
        },
        body: "MZ fake manager",
      }),
    );
    await page.addInitScript((override) => {
      window.__SITE_DATA_OVERRIDE__ = override;
    }, data);
    await page.goto("/");
    const downloads: string[] = [];
    page.on("download", (download) =>
      downloads.push(download.suggestedFilename()),
    );
    await expect(page.getByTestId("Hero--manager-download")).toContainText(
      "Download the manager",
    );
    await expect(page.getByTestId("Hero--manager-download-status")).toHaveCount(
      0,
    );
    for (let index = 0; index < 2; index++) {
      const nextDownload = page.waitForEvent("download");
      await page.getByTestId("Hero--manager-download").click();
      expect((await nextDownload).suggestedFilename()).toBe(
        release.manager.asset,
      );
    }
    expect(downloads).toHaveLength(2);

    // A stale marker from the old persisted-state build must be ignored.
    await page.evaluate((asset) => {
      localStorage.setItem(
        "munchkin-multilang.site.manager-download",
        JSON.stringify({ asset, downloadedAt: Date.now() }),
      );
    }, release.manager.asset);
    await page.reload();
    await expect(page.getByTestId("Hero--manager-download")).toContainText(
      "Download the manager",
    );
    await expect(page.getByTestId("Hero--manager-download-status")).toHaveCount(
      0,
    );
    const thirdDownload = page.waitForEvent("download");
    await page.getByTestId("Hero--manager-download").click();
    await thirdDownload;
    expect(downloads).toHaveLength(3);
  });

  test("visual screenshots 360/768/1440 (en, he, zh-CN) without overflow", async ({
    page,
  }) => {
    fs.mkdirSync(shotsDir, { recursive: true });
    const widths = [360, 768, 1440];
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
      await page.goto("/");
      await page.evaluate(async () => {
        document.documentElement.style.scrollBehavior = "auto";
        await document.fonts.ready;
        for (const img of document.images) {
          (img as HTMLImageElement).loading = "eager";
          void img.decode?.().catch(() => undefined);
        }
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise((resolve) => setTimeout(resolve, 400));
        await Promise.all(
          [...document.images].map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((resolve) => {
                  img.addEventListener("load", () => resolve(), { once: true });
                  img.addEventListener("error", () => resolve(), {
                    once: true,
                  });
                }),
          ),
        );
        window.scrollTo(0, 0);
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(
        1,
      );
      await page.screenshot({
        path: path.join(shotsDir, `site-en-${width}.png`),
        fullPage: true,
      });
    }

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-he").click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const heOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(heOverflow).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: path.join(shotsDir, "site-he-360.png"),
      fullPage: true,
    });

    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/");
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-zh-CN").click();
    const zhOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(zhOverflow).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: path.join(shotsDir, "site-zh-CN-768.png"),
      fullPage: true,
    });
  });

  test("install paths, languages and screenshots follow the conversion order", async ({
    page,
  }) => {
    await page.goto("/");
    const order = await page.evaluate(() => {
      const ids = [
        "Hero",
        "Download",
        "Languages",
        "Screenshots",
        "HowItWorks",
        "Faq",
      ];
      return ids.map((id) => {
        const node = document.querySelector(`[data-testid="${id}"]`);
        return {
          id,
          top: node
            ? node.getBoundingClientRect().top + window.scrollY
            : Number.NaN,
        };
      });
    });
    for (const entry of order) expect(entry.top).not.toBeNaN();
    const tops = order.map((entry) => entry.top);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
    const languages = order.find((entry) => entry.id === "Languages")!;
    const screenshots = order.find((entry) => entry.id === "Screenshots")!;
    expect(languages.top).toBeLessThan(screenshots.top);
    await expect(page.getByTestId("Header--link-screenshots")).toHaveAttribute(
      "href",
      "#screenshots",
    );
    await expect(page.getByTestId("Header--link-download")).toHaveAttribute(
      "href",
      "#download",
    );
  });

  test("all 23 languages are listed as available in game in demand order", async ({
    page,
  }) => {
    await page.goto("/");
    const codes = await page
      .locator(
        '[data-testid="Languages--grid"] [data-testid^="Languages--card-"]',
      )
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          (node.getAttribute("data-testid") ?? "").replace(
            "Languages--card-",
            "",
          ),
        ),
      );
    expect(codes).toEqual(SITE_DATA.languages.map((entry) => entry.code));
    expect(codes).toHaveLength(23);
    expect(codes.slice(0, 6)).toEqual([
      "en",
      "zh-CN",
      "ru",
      "es",
      "pt-BR",
      "de",
    ]);
    expect(codes).toContain("he");
    expect(codes).toContain("ca");

    const languagesText = await page.getByTestId("Languages").innerText();
    expect(languagesText).toContain(
      "All 22 translations plus the English original are already in the game.",
    );
    for (const native of [
      "English",
      "Русский",
      "简体中文",
      "Українська",
      "עברית",
      "Беларуская",
    ]) {
      expect(languagesText).toContain(native);
    }
    for (const stale of [
      "Available in game",
      "In game",
      "Original",
      "Russian",
      "Chinese (Simplified)",
      "Text coverage",
      "Base game",
      "Planned",
      "Candidate",
      "No game table",
      "Coverage comes from",
      "Not in game yet",
    ]) {
      expect(languagesText).not.toContain(stale);
    }
  });

  test("language matrix 360/768/1440 (ru, be, ja, zh-CN, ko, he, de, fr) without overflow", async ({
    page,
  }) => {
    fs.mkdirSync(shotsDir, { recursive: true });
    const widths = [360, 768, 1440];
    const locales = ["ru", "be", "ja", "zh-CN", "ko", "he", "de", "fr"];
    await page.goto("/");
    for (const locale of locales) {
      for (const width of widths) {
        await page.setViewportSize({
          width,
          height: width === 360 ? 780 : 900,
        });
        await page.evaluate((code) => {
          localStorage.setItem("munchkin-multilang.site.locale", code);
        }, locale);
        await page.reload();
        await page.evaluate(async () => {
          document.documentElement.style.scrollBehavior = "auto";
          await document.fonts.ready;
          for (const img of document.images) {
            (img as HTMLImageElement).loading = "eager";
            void img.decode?.().catch(() => undefined);
          }
        });
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(
          overflow,
          `horizontal overflow: ${locale} at ${width}px`,
        ).toBeLessThanOrEqual(1);
        await page.screenshot({
          path: path.join(shotsDir, `site-${locale}-${width}.png`),
          fullPage: true,
        });
      }
    }
  });

  test("shows boot and image skeletons while assets are loading", async ({
    page,
  }) => {
    let releaseJs: () => void = () => undefined;
    const jsGate = new Promise<void>((resolve) => {
      releaseJs = resolve;
    });
    await page.route("**/assets/index-*.js", async (route) => {
      await jsGate;
      await route.continue();
    });
    const bootNavigation = page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#boot-skeleton")).toBeVisible();
    releaseJs();
    await bootNavigation;
    await expect(page.getByTestId("Hero--title")).toBeVisible();
    await expect(page.locator("#boot-skeleton")).toHaveCount(0);

    let releaseImages: () => void = () => undefined;
    const imageGate = new Promise<void>((resolve) => {
      releaseImages = resolve;
    });
    await page.route("**/*.jpg", async (route) => {
      await imageGate;
      await route.continue();
    });
    const imageNavigation = page.goto("/", { waitUntil: "domcontentloaded" });
    await imageNavigation;
    const heroMedia = page.getByTestId("Hero--media");
    await expect(heroMedia).toHaveAttribute("data-loaded", "false");
    const firstSlide = page
      .locator('[data-testid^="Screenshots--open-"]')
      .first();
    await expect(firstSlide).toHaveAttribute("data-loaded", "false");
    const pendingOpacity = await page
      .locator('[data-testid="Hero--media"] img')
      .evaluate((node) => getComputedStyle(node).opacity);
    expect(pendingOpacity).toBe("0");
    releaseImages();
    await expect(heroMedia).toHaveAttribute("data-loaded", "true");
    await expect(firstSlide).toHaveAttribute("data-loaded", "true");
    await expect(page.locator('[data-testid="Hero--media"] img')).toHaveCSS(
      "opacity",
      "1",
    );
  });

  test("CJK locales enlarge the app and relax leading for readability", async ({
    page,
  }) => {
    await page.goto("/");
    const expectations = [
      ["zh-CN", 1.08, 1.75],
      ["zh-TW", 1.08, 1.75],
      ["ja", 1.07, 1.7],
      ["ko", 1.04, 1.65],
      ["ru", null, null],
    ] as const;
    for (const [locale, zoom, leading] of expectations) {
      await page.evaluate((code) => {
        localStorage.setItem("munchkin-multilang.site.locale", code);
      }, locale);
      await page.reload();
      await expect(page.getByTestId("Hero--title")).toBeVisible();
      const metrics = await page.evaluate(() => {
        const root = document.getElementById("root");
        const paragraph = document.querySelector("#top p");
        const rootStyle = root ? getComputedStyle(root) : null;
        const paragraphStyle = paragraph ? getComputedStyle(paragraph) : null;
        return {
          zoom:
            rootStyle?.zoom && rootStyle.zoom !== "normal"
              ? Number(rootStyle.zoom)
              : 1,
          ratio:
            paragraphStyle && paragraphStyle.lineHeight !== "normal"
              ? Number.parseFloat(paragraphStyle.lineHeight) /
                Number.parseFloat(paragraphStyle.fontSize)
              : 1,
        };
      });
      if (zoom === null) {
        expect(metrics.zoom).toBeCloseTo(1, 2);
      } else {
        expect(metrics.zoom, `${locale} zoom`).toBeCloseTo(zoom, 2);
        expect(metrics.ratio, `${locale} body leading`).toBeCloseTo(
          leading ?? 1,
          1,
        );
      }
    }
  });

  test("hero stats stack value above label and anchors clear the sticky header", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const stacked = await page.getByTestId("Hero").evaluate((root) => {
      const spans = [...root.querySelectorAll("span")];
      const value = spans.find((node) => node.textContent?.trim() === "23");
      const label = spans.find(
        (node) => node.textContent === "Languages in game",
      );
      if (!value || !label) return { ok: false, reason: "stats missing" };
      const valueRect = value.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      return {
        ok: labelRect.top >= valueRect.bottom - 1,
        gap: labelRect.top - valueRect.bottom,
      };
    });
    expect(stacked.ok, JSON.stringify(stacked)).toBe(true);
    const stats = await page.getByTestId("Hero").innerText();
    expect(stats).toContain("22");
    expect(stats).toContain("Complete translations");
    expect(stats).toContain("Steps to install");
    expect(stats).not.toContain("One-click install");
    expect(stats).not.toContain("Not in game yet");

    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
    });
    // The header nav (including the Languages link) is desktop-only; verify
    // the anchor offset at a viewport where it is actually visible.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByTestId("Header--link-languages").click();
    await page.waitForFunction(() => {
      const header = document
        .querySelector('[data-testid="Header"]')
        ?.getBoundingClientRect();
      const heading = document
        .querySelector("#languages h2")
        ?.getBoundingClientRect();
      return Boolean(
        header &&
        heading &&
        heading.top >= header.bottom + 4 &&
        heading.top < window.innerHeight,
      );
    });
  });

  test("mobile navigation menu opens, closes on Escape and navigates to sections", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const toggle = page.getByTestId("Header--menu-toggle");
    const mobileMenu = page.getByTestId("Header--mobile-menu");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("Header--nav")).toBeHidden();
    await expect(mobileMenu).toHaveCount(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(mobileMenu).toBeVisible();
    await expect(
      mobileMenu.getByTestId("Header--mobile-link-download"),
    ).toHaveAttribute("href", "#download");
    await expect(
      mobileMenu.getByTestId("Header--mobile-link-faq"),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(mobileMenu).toHaveCount(0);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    await toggle.click();
    await mobileMenu.getByTestId("Header--mobile-link-faq").click();
    await expect(mobileMenu).toHaveCount(0);
    await expect(page).toHaveURL(/#faq$/);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(toggle).toBeHidden();
    await expect(page.getByTestId("Header--nav")).toBeVisible();
  });

  test("reduced-motion preference disables smooth scrolling", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    expect(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).scrollBehavior,
      ),
    ).toBe("auto");
  });
});
