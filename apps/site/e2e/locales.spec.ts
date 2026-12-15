import { expect, test } from "@playwright/test";
import { LOCALE_CODES, textDirection } from "@munchkin-multilang/ui/locales";
import { SITE_MESSAGES } from "../src/shared/i18n/locales";

const BASE_URL =
  process.env.SITE_E2E_URL ??
  `http://127.0.0.1:4173${process.env.VITE_BASE ?? "/munchkin-multilang-dx-mods/"}`;

const HERO_TITLE = "Play Munchkin in your language";
const HERO_LEAD =
  "A free, unofficial fan translation for Munchkin Digital. Cards, rules, jokes and DLC text — in the language you actually think in.";
const CTA = "Download manager";
const FAQ_Q = "Is this official?";
const ALT = "Main menu in Russian";
const META_TITLE =
  "Munchkin Multilang — unofficial multilingual fan translation for Munchkin Digital";
const META_DESC =
  "Free fan translation for Munchkin Digital: every interface language, runtime hook, no game files replaced. Manager, releases and install guide.";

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
      const expectedCta = code === "en" ? CTA : SITE_MESSAGES[CTA][code];
      const expectedFaq = code === "en" ? FAQ_Q : SITE_MESSAGES[FAQ_Q][code];
      const expectedAlt = code === "en" ? ALT : SITE_MESSAGES[ALT][code];
      const expectedMetaTitle =
        code === "en" ? META_TITLE : SITE_MESSAGES[META_TITLE][code];
      const expectedMetaDesc =
        code === "en" ? META_DESC : SITE_MESSAGES[META_DESC][code];

      expect(expectedTitle.trim().length).toBeGreaterThan(0);
      expect(expectedCta.trim().length).toBeGreaterThan(0);
      expect(expectedFaq.trim().length).toBeGreaterThan(0);

      await expect(page.getByTestId("Hero--title")).toHaveText(expectedTitle);
      await expect(page.getByTestId("Hero--lead")).toHaveText(expectedLead);
      await expect(page.getByTestId("Hero--download")).toContainText(
        expectedCta,
      );
      await expect(page.getByTestId("Faq--trigger-0")).toContainText(
        expectedFaq,
      );
      await expect(page).toHaveTitle(expectedMetaTitle);
      await expect(page.locator('meta[name="description"]')).toHaveAttribute(
        "content",
        expectedMetaDesc,
      );
      await expect(
        page.getByTestId("Hero--media").locator("img"),
      ).toHaveAttribute("alt", expectedAlt);

      if (code !== "en") {
        expect(expectedTitle).not.toBe(HERO_TITLE);
        expect(expectedLead).not.toBe(HERO_LEAD);
        expect(expectedCta).not.toBe(CTA);
        expect(expectedFaq).not.toBe(FAQ_Q);
        expect(expectedAlt).not.toBe(ALT);
        await expect(page.locator("body")).not.toContainText(HERO_LEAD);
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
});
