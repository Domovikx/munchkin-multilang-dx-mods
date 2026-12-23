import { expect, test, type Page } from "@playwright/test";
import {
  LOCALE_CODES,
  textDirection,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { SITE_MESSAGES } from "../src/shared/i18n/locales";
import { managerDeepLink } from "../src/shared/lib/manager-link";

type SiteKey = keyof typeof SITE_MESSAGES;

function translated(key: SiteKey, code: LocaleCode): string {
  return code === "en" ? key : SITE_MESSAGES[key][code];
}

async function openLocale(page: Page, code: LocaleCode): Promise<void> {
  await page.getByTestId("LanguageSwitcher--trigger").click();
  await page.getByTestId(`LanguageSwitcher--option-${code}`).click();
  await expect(page.locator("html")).toHaveAttribute("lang", code);
}

const BASE_URL =
  process.env.SITE_E2E_URL ??
  `http://127.0.0.1:4173${process.env.VITE_BASE ?? "/munchkin-multilang-dx-mods/"}`;

const HERO_TITLE = "Play Munchkin in your language";
const HERO_LEAD =
  "Free, unofficial fan translation for Munchkin Digital: 22 complete translations for menus, cards, rules, jokes and DLC. No game files are changed.";
const INSTALL_CTA = "Install translation";
const DOWNLOAD_CTA = "Download the manager";
const MANUAL_CTA = "Manual install";
const GUIDE_TITLE = "How to install manually";
const REMOVE_CTA = "Remove mod via manager";
const STEP2_HINT =
  "Run the downloaded manager once — after that this button opens it and starts the install.";
const DOWNLOAD_LEAD =
  "Two ways to install: the Windows manager in two steps — download it once, then install the translation — or manually from the archive. All files are on GitHub Releases.";
const STEPS_LABEL = "Steps to install";
const ARCHIVE_CTA = "Download main.7z";
const VERIFY_LABEL = "Verify download";
const REMOVE_QUESTION = "How do I remove the translation?";
const REMOVE_ANSWER =
  "Open the manager and remove the mod — it deletes only the files the mod added. The game itself is not changed.";
const FAQ_Q = "Is this official?";
const ALT = "Main menu in Russian";
const HERO_ALT_BY_LOCALE: Partial<Record<LocaleCode, SiteKey>> = {
  ru: "Main menu in Russian",
  "zh-CN": "Main menu in Simplified Chinese",
  ja: "Main menu in Japanese",
  de: "Main menu in German",
};
function heroAltKey(code: LocaleCode): SiteKey {
  return HERO_ALT_BY_LOCALE[code] ?? ALT;
}
const HERO_FILE_BY_LOCALE: Partial<Record<LocaleCode, string>> = {
  ru: "01-main-menu-ru.jpg",
  "zh-CN": "08-main-menu-zh-cn.jpg",
  ja: "07-main-menu-ja.jpg",
  de: "10-main-menu-de.jpg",
};
const META_TITLE =
  "Munchkin Multilang — unofficial multilingual fan translation for Munchkin Digital";
const META_DESC =
  "Free fan translation for Munchkin Digital: all 23 languages in game, 22 complete translations, no game files changed. Portable manager, releases and FAQ.";

test.use({ locale: "en-US" });

test.describe("23 UI locales", () => {
  test("switching every registry locale changes hero/CTA/FAQ, meta, alt and html lang/dir", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    for (const code of LOCALE_CODES) {
      await page.getByTestId("LanguageSwitcher--trigger").click();
      await page.getByTestId(`LanguageSwitcher--option-${code}`).click();

      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        textDirection(code),
      );
      expect(
        await page.evaluate(() => document.documentElement.dataset.locale),
      ).toBe(code);

      const expectedTitle =
        code === "en" ? HERO_TITLE : SITE_MESSAGES[HERO_TITLE][code];
      const expectedLead =
        code === "en" ? HERO_LEAD : SITE_MESSAGES[HERO_LEAD][code];
      const expectedInstallCta =
        code === "en" ? INSTALL_CTA : SITE_MESSAGES[INSTALL_CTA][code];
      const expectedDownloadCta =
        code === "en" ? DOWNLOAD_CTA : SITE_MESSAGES[DOWNLOAD_CTA][code];
      const expectedManualCta =
        code === "en" ? MANUAL_CTA : SITE_MESSAGES[MANUAL_CTA][code];
      const expectedGuideTitle =
        code === "en" ? GUIDE_TITLE : SITE_MESSAGES[GUIDE_TITLE][code];
      const expectedRemoveCta =
        code === "en" ? REMOVE_CTA : SITE_MESSAGES[REMOVE_CTA][code];
      const expectedHint =
        code === "en" ? STEP2_HINT : SITE_MESSAGES[STEP2_HINT][code];
      const expectedDownloadLead =
        code === "en" ? DOWNLOAD_LEAD : SITE_MESSAGES[DOWNLOAD_LEAD][code];
      const expectedStepsLabel =
        code === "en" ? STEPS_LABEL : SITE_MESSAGES[STEPS_LABEL][code];
      const expectedArchiveCta =
        code === "en" ? ARCHIVE_CTA : SITE_MESSAGES[ARCHIVE_CTA][code];
      const expectedVerifyLabel =
        code === "en" ? VERIFY_LABEL : SITE_MESSAGES[VERIFY_LABEL][code];
      const expectedRemoveQuestion =
        code === "en" ? REMOVE_QUESTION : SITE_MESSAGES[REMOVE_QUESTION][code];
      const expectedRemoveAnswer =
        code === "en" ? REMOVE_ANSWER : SITE_MESSAGES[REMOVE_ANSWER][code];
      const expectedFaq = code === "en" ? FAQ_Q : SITE_MESSAGES[FAQ_Q][code];
      const expectedAlt = translated(heroAltKey(code), code);
      const expectedMetaTitle =
        code === "en" ? META_TITLE : SITE_MESSAGES[META_TITLE][code];
      const expectedMetaDesc =
        code === "en" ? META_DESC : SITE_MESSAGES[META_DESC][code];

      expect(expectedTitle.trim().length).toBeGreaterThan(0);
      expect(expectedFaq.trim().length).toBeGreaterThan(0);

      await expect(page.getByTestId("Hero--title")).toHaveText(expectedTitle);
      await expect(page.getByTestId("Hero--lead")).toHaveText(expectedLead);
      await expect(page.getByTestId("Hero--download")).toHaveCount(0);
      await expect(page.getByTestId("Hero")).toContainText(expectedStepsLabel);
      await expect(page.getByTestId("Hero--manager-download")).toContainText(
        expectedDownloadCta,
      );
      await expect(
        page.getByTestId("Hero--manager-download"),
      ).not.toContainText(`1. ${expectedDownloadCta}`);
      await expect(page.getByTestId("Hero--manager-install")).toContainText(
        expectedInstallCta,
      );
      await expect(page.getByTestId("Hero--manager-install")).not.toContainText(
        `2. ${expectedInstallCta}`,
      );
      await expect(page.getByTestId("Hero--manager-install")).toHaveAttribute(
        "href",
        managerDeepLink("install", code),
      );
      await expect(page.getByTestId("Hero--manager-install-hint")).toHaveText(
        expectedHint,
      );
      await expect(page.getByTestId("Hero--manager-install-status")).toHaveText(
        "",
      );
      await expect(page.getByTestId("Hero--manual-install")).toContainText(
        expectedManualCta,
      );
      await expect(page.getByTestId("Download")).toContainText(
        expectedDownloadLead,
      );
      await expect(page.getByTestId("Download--archive-link")).toContainText(
        expectedArchiveCta,
      );
      await expect(
        page.getByTestId("Download--verify").locator("summary"),
      ).toContainText(expectedVerifyLabel);
      await expect(page.getByTestId("Download--guide")).toContainText(
        expectedGuideTitle,
      );
      await expect(page.getByTestId("Download--manager-link")).toContainText(
        expectedDownloadCta,
      );
      await expect(
        page.getByTestId("Download--manager-link"),
      ).not.toContainText(`1. ${expectedDownloadCta}`);
      await expect(page.getByTestId("Download--manager-install")).toContainText(
        expectedInstallCta,
      );
      await expect(
        page.getByTestId("Download--manager-install"),
      ).not.toContainText(`2. ${expectedInstallCta}`);
      await expect(
        page.getByTestId("Download--manager-install"),
      ).toHaveAttribute("href", managerDeepLink("install", code));
      await expect(page.getByTestId("Download--manager-uninstall")).toHaveCount(
        0,
      );
      await expect(
        page.getByTestId("Download--manager-install-hint"),
      ).toHaveText(expectedHint);
      await expect(
        page.getByTestId("Download--manager-install-status"),
      ).toHaveText("");
      await expect(page.getByTestId("Faq--trigger-0")).toContainText(
        expectedFaq,
      );
      await expect(page.getByTestId("Faq--trigger-13")).toContainText(
        expectedRemoveQuestion,
      );
      await expect(page.getByTestId("Faq--answer-13")).toContainText(
        expectedRemoveAnswer,
      );
      await expect(page.getByTestId("Faq--uninstall")).toHaveAttribute(
        "href",
        managerDeepLink("uninstall", code),
      );
      await expect(page.getByTestId("Faq--uninstall")).toContainText(
        expectedRemoveCta,
      );
      await expect(page).toHaveTitle(expectedMetaTitle);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        expectedMetaDesc,
      );
      await expect(
        page.getByTestId("Hero--media").locator("img"),
      ).toHaveAttribute("alt", expectedAlt);
      await expect(
        page.getByTestId("Hero--media").locator("img"),
      ).toHaveAttribute(
        "src",
        new RegExp(`/${HERO_FILE_BY_LOCALE[code] ?? "01-main-menu-ru\\.jpg"}$`),
      );

      if (code !== "en") {
        expect(expectedTitle).not.toBe(HERO_TITLE);
        expect(expectedLead).not.toBe(HERO_LEAD);
        expect(expectedStepsLabel).not.toBe(STEPS_LABEL);
        expect(expectedInstallCta).not.toBe(INSTALL_CTA);
        expect(expectedManualCta).not.toBe(MANUAL_CTA);
        expect(expectedGuideTitle).not.toBe(GUIDE_TITLE);
        expect(expectedRemoveCta).not.toBe(REMOVE_CTA);
        expect(expectedHint).not.toBe(STEP2_HINT);
        expect(expectedDownloadLead).not.toBe(DOWNLOAD_LEAD);
        expect(expectedArchiveCta).not.toBe(ARCHIVE_CTA);
        expect(expectedVerifyLabel).not.toBe(VERIFY_LABEL);
        expect(expectedRemoveQuestion).not.toBe(REMOVE_QUESTION);
        expect(expectedRemoveAnswer).not.toBe(REMOVE_ANSWER);
        expect(expectedFaq).not.toBe(FAQ_Q);
        expect(expectedAlt).not.toBe(ALT);
        await expect(page.locator("body")).not.toContainText(HERO_LEAD);
        await expect(page.locator("body")).not.toContainText(DOWNLOAD_LEAD);
        await expect(page.locator("body")).not.toContainText(FAQ_Q);
      }

      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/\{[a-z_]+\}/i);
      expect(bodyText).not.toContain("undefined");
      expect(bodyText).not.toContain("NaN");
    }
  });

  test("RTL Hebrew sets document direction and mirrors layout", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-he").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).direction,
      ),
    ).toBe("rtl");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("choice is stored in localStorage and survives reload", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByTestId("LanguageSwitcher--trigger").click();
    await page.getByTestId("LanguageSwitcher--option-he").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    expect(
      await page.evaluate(() =>
        localStorage.getItem("munchkin-multilang.site.locale"),
      ),
    ).toBe("he");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByTestId("Hero--title")).toHaveText(
      SITE_MESSAGES[HERO_TITLE].he,
    );
  });

  test("language switcher closes on Escape and outside click", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = page.getByTestId("LanguageSwitcher--trigger");
    await trigger.click();
    await expect(page.getByTestId("LanguageSwitcher--menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("LanguageSwitcher--menu")).toHaveCount(0);

    await trigger.click();
    await expect(page.getByTestId("LanguageSwitcher--menu")).toBeVisible();
    await page.locator("main").click({ position: { x: 5, y: 5 } });
    await expect(page.getByTestId("LanguageSwitcher--menu")).toHaveCount(0);
  });

  test("auto-detects the browser locale", async ({ browser }) => {
    const context = await browser.newContext({ locale: "de-DE" });
    const page = await context.newPage();
    await page.goto(BASE_URL);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    await expect(page.getByTestId("Hero--title")).toHaveText(
      SITE_MESSAGES[HERO_TITLE].de,
    );
    await context.close();
  });

  test("unknown browser locale falls back to English", async ({ browser }) => {
    const context = await browser.newContext({ locale: "en-GB" });
    const page = await context.newPage();
    await page.goto(BASE_URL);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByTestId("Hero--title")).toHaveText(HERO_TITLE);
    await context.close();
  });

  test("rapid A→B→C→A switches refresh title, meta, OG tags and alts without stale text", async ({
    page,
  }) => {
    await page.goto("/");
    const sequence: LocaleCode[] = [
      "ru",
      "de",
      "ru",
      "en",
      "he",
      "pt-BR",
      "ja",
      "zh-TW",
      "fi",
      "en",
    ];
    let previous: LocaleCode | null = null;
    for (const code of sequence) {
      await openLocale(page, code);
      const title = translated(
        "Munchkin Multilang — unofficial multilingual fan translation for Munchkin Digital",
        code,
      );
      const description = translated(META_DESC, code);
      await expect(page).toHaveTitle(title);
      expect(
        await page.locator('meta[name="description"]').getAttribute("content"),
      ).toBe(description);
      expect(
        await page.locator('meta[property="og:title"]').getAttribute("content"),
      ).toBe(title);
      expect(
        await page
          .locator('meta[property="og:description"]')
          .getAttribute("content"),
      ).toBe(description);
      expect(
        await page
          .locator('meta[property="og:locale"]')
          .getAttribute("content"),
      ).toBe(code.replace("-", "_"));
      await expect(page.locator("html")).toHaveAttribute(
        "dir",
        textDirection(code),
      );
      await expect(
        page.getByTestId("Hero--media").locator("img"),
      ).toHaveAttribute("alt", translated(heroAltKey(code), code));
      expect(
        await page.evaluate(() =>
          localStorage.getItem("munchkin-multilang.site.locale"),
        ),
      ).toBe(code);

      const body = (await page.locator("body").textContent()) ?? "";
      for (const key of [HERO_TITLE, HERO_LEAD, INSTALL_CTA, FAQ_Q] as const) {
        if (previous && previous !== code) {
          const stale = translated(key, previous);
          const current = translated(key, code);
          if (stale !== current) {
            expect(
              body,
              `${code} still shows ${previous}: ${stale}`,
            ).not.toContain(stale);
          }
        }
        expect(body).toContain(translated(key, code));
      }
      expect(body).not.toMatch(/\{[a-z_]+\}/i);
      previous = code;
    }
  });

  test("language switcher keyboard: Enter/arrows/Home/End, selected option scroll, Escape returns focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    const trigger = page.getByTestId("LanguageSwitcher--trigger");
    const menu = page.getByTestId("LanguageSwitcher--menu");
    const activeTestId = () =>
      page.evaluate(
        () =>
          (document.activeElement as HTMLElement | null)?.getAttribute(
            "data-testid",
          ) ?? null,
      );
    const selectedVisible = () =>
      page.evaluate(() => {
        const list = document.querySelector<HTMLElement>(
          '[data-testid="LanguageSwitcher--menu"]',
        );
        const option = document.activeElement as HTMLElement | null;
        if (!list || !option) return null;
        const listRect = list.getBoundingClientRect();
        const optionRect = option.getBoundingClientRect();
        return {
          inView:
            optionRect.top >= listRect.top - 1 &&
            optionRect.bottom <= listRect.bottom + 1,
          scrollTop: list.scrollTop,
          locale: option.getAttribute("data-locale"),
        };
      });

    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    const scrollbar = await menu.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        overflowY: style.overflowY,
        scrollbarWidth: style.scrollbarWidth,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      };
    });
    expect(scrollbar.overflowY).toBe("auto");
    expect(scrollbar.scrollbarWidth).toBe("thin");
    expect(scrollbar.scrollHeight).toBeGreaterThan(scrollbar.clientHeight);
    expect(await activeTestId()).toBe("LanguageSwitcher--option-en");
    await page.keyboard.press("ArrowDown");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-zh-CN");
    await page.keyboard.press("End");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-be");
    const end = await selectedVisible();
    expect(end?.locale).toBe("be");
    expect(end?.inView).toBe(true);
    expect(end?.scrollTop).toBeGreaterThan(0);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "be");
    await expect(menu).toHaveCount(0);
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");

    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    expect(await activeTestId()).toBe("LanguageSwitcher--option-be");
    expect((await selectedVisible())?.inView).toBe(true);
    await page.keyboard.press("Home");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-en");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");
    await expect(page.locator("html")).toHaveAttribute("lang", "be");

    await page.keyboard.press("ArrowUp");
    await expect(menu).toBeVisible();
    expect(await activeTestId()).toBe("LanguageSwitcher--option-be");
    await page.keyboard.press("ArrowUp");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-he");
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "he");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");

    await openLocale(page, "pt-BR");
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");
    const clip = await page.evaluate(() => {
      const label = document.querySelector<HTMLElement>(
        '[data-testid="LanguageSwitcher--trigger"] span[lang]',
      );
      return label ? label.scrollWidth - label.clientWidth : null;
    });
    expect(clip).toBeLessThanOrEqual(1);
    await expect(trigger).toContainText("Português (Brasil)");
    await expect(trigger).toHaveAttribute("aria-label", /Português \(Brasil\)/);
  });

  test("language menu fits 360 px viewport and shows selected option (pt-BR, ca, he)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/");
    for (const code of ["pt-BR", "ca", "he"] as const) {
      await page.evaluate(
        (value) =>
          localStorage.setItem("munchkin-multilang.site.locale", value),
        code,
      );
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await page.getByTestId("LanguageSwitcher--trigger").click();
      const menu = page.getByTestId("LanguageSwitcher--menu");
      await expect(menu).toBeVisible();
      const geometry = await page.evaluate((locale) => {
        const list = document.querySelector<HTMLElement>(
          '[data-testid="LanguageSwitcher--menu"]',
        );
        const option = document.querySelector<HTMLElement>(
          `[data-testid="LanguageSwitcher--option-${locale}"]`,
        );
        const trigger = document.querySelector<HTMLElement>(
          '[data-testid="LanguageSwitcher--trigger"]',
        );
        if (!list || !option || !trigger) return null;
        const listRect = list.getBoundingClientRect();
        const optionRect = option.getBoundingClientRect();
        const label = trigger.querySelector<HTMLElement>("span[lang]");
        return {
          fits:
            listRect.left >= 0 &&
            listRect.right <= window.innerWidth &&
            listRect.top >= 0 &&
            listRect.bottom <= window.innerHeight,
          selectedVisible:
            optionRect.top >= listRect.top - 1 &&
            optionRect.bottom <= listRect.bottom + 1,
          activeLocale:
            document.activeElement?.getAttribute("data-locale") ?? null,
          selectedAttr: option.getAttribute("aria-selected"),
          clippedLabel: label ? label.scrollWidth - label.clientWidth : null,
        };
      }, code);
      expect(geometry, code).not.toBeNull();
      expect(geometry?.fits, `${code} menu fits`).toBe(true);
      expect(geometry?.selectedVisible, `${code} selected visible`).toBe(true);
      expect(geometry?.activeLocale, `${code} active option`).toBe(code);
      expect(geometry?.selectedAttr, `${code} aria-selected`).toBe("true");
      expect(
        geometry?.clippedLabel,
        `${code} trigger label`,
      ).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(page.getByTestId("LanguageSwitcher--trigger")).toBeFocused();
    }
  });

  test("header never overlaps across all 23 locales at 360/960/1024/1120/1440", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    for (const code of LOCALE_CODES) {
      await page.evaluate(
        (value) =>
          localStorage.setItem("munchkin-multilang.site.locale", value),
        code,
      );
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      for (const width of [360, 960, 1024, 1120, 1440]) {
        await page.setViewportSize({
          width,
          height: width === 360 ? 780 : 900,
        });
        const layout = await page.evaluate(() => {
          const box = (selector: string) => {
            const element = document.querySelector<HTMLElement>(selector);
            if (!element) return null;
            const style = getComputedStyle(element);
            if (style.display === "none" || style.visibility === "hidden") {
              return null;
            }
            const rect = element.getBoundingClientRect();
            return {
              left: rect.left,
              right: rect.right,
              top: rect.top,
              bottom: rect.bottom,
              height: rect.height,
            };
          };
          const overlaps = (
            a: ReturnType<typeof box>,
            b: ReturnType<typeof box>,
          ) =>
            Boolean(
              a &&
              b &&
              a.left < b.right - 1 &&
              b.left < a.right - 1 &&
              a.top < b.bottom - 1 &&
              b.top < a.bottom - 1,
            );
          const brand = box('[data-testid="Header--brand"]');
          const nav = box('[data-testid="Header--nav"]');
          const switcher = box('[data-testid="LanguageSwitcher"]');
          const menuButton = box('[data-testid="Header--menu-toggle"]');
          const header = box('[data-testid="Header"]');
          const brandLink = document.querySelector<HTMLElement>(
            '[data-testid="Header--brand"]',
          );
          const brandName = document.querySelector<HTMLElement>(
            '[data-testid="Header--brand"] span:not([aria-hidden])',
          );
          const label = document.querySelector<HTMLElement>(
            '[data-testid="LanguageSwitcher--trigger"] span[lang]',
          );
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            headerHeight: header?.height ?? 0,
            brandNav: overlaps(brand, nav),
            brandSwitcher: overlaps(brand, switcher),
            navSwitcher: overlaps(nav, switcher),
            brandMenu: overlaps(brand, menuButton),
            switcherMenu: overlaps(switcher, menuButton),
            navVisible: Boolean(nav),
            menuVisible: Boolean(menuButton),
            brandNameVisible: Boolean(
              brandName && getComputedStyle(brandName).display !== "none",
            ),
            brandAria: brandLink?.getAttribute("aria-label") ?? "",
            labelClip: label ? label.scrollWidth - label.clientWidth : 0,
          };
        });
        const at = `${code} @${width}`;
        expect(
          layout.overflow,
          `${at} horizontal overflow`,
        ).toBeLessThanOrEqual(1);
        // CJK locales zoom #root up to 1.08, so a 64px bar becomes ~70.2px.
        expect(layout.headerHeight, `${at} header height`).toBeLessThanOrEqual(
          76,
        );
        expect(layout.brandNav, `${at} brand/nav overlap`).toBe(false);
        expect(layout.brandSwitcher, `${at} brand/switcher overlap`).toBe(
          false,
        );
        expect(layout.navSwitcher, `${at} nav/switcher overlap`).toBe(false);
        expect(layout.brandMenu, `${at} brand/menu overlap`).toBe(false);
        expect(layout.switcherMenu, `${at} switcher/menu overlap`).toBe(false);
        expect(layout.brandAria, `${at} brand accessible name`).toBe(
          "Munchkin Multilang",
        );
        expect(
          layout.labelClip,
          `${at} trigger label clipped`,
        ).toBeLessThanOrEqual(1);
        expect(layout.navVisible, `${at} nav visible`).toBe(width >= 960);
        expect(layout.menuVisible, `${at} menu visible`).toBe(width < 960);
        expect(layout.brandNameVisible, `${at} brand name visible`).toBe(
          width >= 1120 || (width > 560 && width < 960),
        );
      }
    }
  });

  test("FAQ state, hash and scroll anchor survive a language switch", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/#faq");
    await expect(page.getByTestId("Faq--trigger-2")).toBeVisible();
    await page.waitForFunction(() => {
      const faq = document.querySelector("#faq");
      return faq && Math.abs(faq.getBoundingClientRect().top - 80) <= 4;
    });
    await page.getByTestId("Faq--trigger-2").click();
    await expect(page.getByTestId("Faq--trigger-2")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const snapshot = () =>
      page.evaluate(() => ({
        faqTop: Math.round(
          document.querySelector("#faq")?.getBoundingClientRect().top ?? -1,
        ),
        hash: location.hash,
        open: [...document.querySelectorAll('[data-testid^="Faq--trigger-"]')]
          .map((button) => button.getAttribute("aria-expanded"))
          .join(","),
      }));
    const before = await snapshot();
    expect(before.open.startsWith("true,false,true,")).toBe(true);

    for (const code of ["de", "ru"] as const) {
      // DOM clicks emulate a real pointer click on the sticky switcher
      // without Playwright's auto-scroll of the sticky header.
      await page
        .getByTestId("LanguageSwitcher--trigger")
        .evaluate((element) => (element as HTMLElement).click());
      await page
        .getByTestId(`LanguageSwitcher--option-${code}`)
        .evaluate((element) => (element as HTMLElement).click());
      await expect(page.locator("html")).toHaveAttribute("lang", code);
      await page.waitForTimeout(100);
      const after = await snapshot();
      expect(after.hash, `${code} hash`).toBe("#faq");
      expect(after.open, `${code} FAQ open state`).toBe(before.open);
      expect(
        Math.abs(after.faqTop - before.faqTop),
        `${code} scroll anchor moved`,
      ).toBeLessThanOrEqual(4);
    }
  });
});
