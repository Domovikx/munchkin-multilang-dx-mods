import { expect, test, type Page } from "@playwright/test";
import {
  LOCALE_CODES,
  textDirection,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { SITE_MESSAGES } from "../src/shared/i18n/locales";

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
      const description = translated(
        "Free fan translation for Munchkin Digital: every interface language, runtime hook, no game files replaced. Manager, releases and install guide.",
        code,
      );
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
      ).toHaveAttribute("alt", translated(ALT, code));
      expect(
        await page.evaluate(() =>
          localStorage.getItem("munchkin-multilang.site.locale"),
        ),
      ).toBe(code);

      const body = (await page.locator("body").textContent()) ?? "";
      for (const key of [HERO_TITLE, HERO_LEAD, CTA, FAQ_Q] as const) {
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
    expect(await activeTestId()).toBe("LanguageSwitcher--option-en");
    await page.keyboard.press("ArrowDown");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-ru");
    await page.keyboard.press("End");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-ca");
    const end = await selectedVisible();
    expect(end?.locale).toBe("ca");
    expect(end?.inView).toBe(true);
    expect(end?.scrollTop).toBeGreaterThan(0);
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("lang", "ca");
    await expect(menu).toHaveCount(0);
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");

    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    expect(await activeTestId()).toBe("LanguageSwitcher--option-ca");
    expect((await selectedVisible())?.inView).toBe(true);
    await page.keyboard.press("Home");
    expect(await activeTestId()).toBe("LanguageSwitcher--option-en");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    expect(await activeTestId()).toBe("LanguageSwitcher--trigger");
    await expect(page.locator("html")).toHaveAttribute("lang", "ca");

    await page.keyboard.press("ArrowUp");
    await expect(menu).toBeVisible();
    expect(await activeTestId()).toBe("LanguageSwitcher--option-ca");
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
            navVisible: Boolean(nav),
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
        expect(layout.headerHeight, `${at} header height`).toBeLessThanOrEqual(
          70,
        );
        expect(layout.brandNav, `${at} brand/nav overlap`).toBe(false);
        expect(layout.brandSwitcher, `${at} brand/switcher overlap`).toBe(
          false,
        );
        expect(layout.navSwitcher, `${at} nav/switcher overlap`).toBe(false);
        expect(layout.brandAria, `${at} brand accessible name`).toBe(
          "Munchkin Multilang",
        );
        expect(
          layout.labelClip,
          `${at} trigger label clipped`,
        ).toBeLessThanOrEqual(1);
        expect(layout.navVisible, `${at} nav visible`).toBe(width >= 960);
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

  test("fixed machine-translation lapses stay fixed on the rendered page", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.goto("/");
    const checks: Record<
      string,
      {
        readonly contains: readonly string[];
        readonly absent: readonly string[];
      }
    > = {
      fi: {
        contains: [
          "Pelin kieliversiot",
          "Pelin kieliversio",
          "Lisäkieliversio",
          "Ei pelitaulukkoa",
          "Ottelun käsi venäjäksi",
          "Kortin tiedot venäjäksi",
          "Hae Windows-hallintaohjelma",
          "hallintaohjelmalla",
          "CJK-varafontti",
          "Steam-version päällä",
        ],
        absent: [
          "Pelipaikkakunnat",
          "Pelipaikkakunta",
          "Lisäpaikkakunta",
          "Ei pelipöytää",
          "rakennuksen",
          "hallinnalla",
          "Hae hallinta",
          "Otteluhand",
          "Korttieteen",
          "varakopi",
          "Steam-vaatimusjärjestystä",
        ],
      },
      da: {
        contains: [
          "Spillocales",
          "Spillocale",
          "Ekstra locale",
          "Ingen spiltabel",
          "Hent manageren",
          "sprogregister",
          "Rigtige billeder",
          "sprogskift under kørsel",
        ],
        absent: [
          "Spillokaler",
          "Ekstra lokale",
          "Intet spilletabel",
          "ved hver bygning",
          "hent manageren",
          "sprogregistrering",
          "skift til runtime-sproget",
          "officielle lokaliteter",
        ],
      },
      sv: {
        contains: [
          "Spelspråk",
          "Extra språk",
          "Ingen speltabell",
          "våra tabeller",
          "Kort på handen på ryska",
          "Riktiga bilder",
          "Inofficiellt fanprojekt",
        ],
        absent: [
          "Spellokaler",
          "Spellokal",
          "Extra lokal",
          "Inget spelbord",
          "våra bord",
          "Spelhandskort",
          "Verkliga ramar",
          "Oofficiellt",
          "vid varje bygge",
          "extra lokaler",
        ],
      },
      nl: {
        contains: [
          "hoofdarchief",
          "Taal-dropdown met extra talen",
          "Bestendig tegen spelupdates",
          "Kaarten op hand",
        ],
        absent: [
          "Hoofdartefact",
          "extra locaties",
          "Bestand bij spelupdates",
          "Spelershand",
          "Geen spelentabel",
        ],
      },
      cs: {
        contains: [
          "Dodatečný jazyk",
          "s dalšími jazyky",
          "nainstalujte aktualizovaný mod z nového vydání",
          "společný jazykový registr",
          "fonty pod OFL 1.1",
        ],
        absent: [
          "Dodatečná lokalita",
          "s dalšími lokalitami",
          "stažení nového vydání modu;",
          "jazykovou registraci",
          "pořadí požadavků na Steamu",
          "pluginová složka",
          "vedle herního souboru",
        ],
      },
      tr: {
        contains: [
          "Metin kapsamı:",
          "Ek diller içeren dil açılır menüsü",
          "korumalı olmadıkça",
          "Rusça yerel lobi",
          "Çince CJK yedek fontu",
          "dil kayıt defteri",
        ],
        absent: [
          "Metin kapsama alanı",
          "Ek yerel diller",
          "korumalı değilse",
          "Yerel lobi Rusça",
          "yedek dili",
          "dil kaydı",
        ],
      },
      ca: {
        contains: [
          "algunes localitzacions oficials",
          "amb localitzacions addicionals",
        ],
        absent: ["alguns locals oficials", "altres localitzacions addicionals"],
      },
      pt: {
        contains: [
          "Nada é modificado",
          "Detalhes da carta em russo",
          "o arquivo principal",
          "mais opções de idioma",
        ],
        absent: [
          "Detalhes do cartão",
          "Ficheiro principal",
          "o ficheiro principal",
          "Nada é corrigido",
        ],
      },
      "pt-BR": {
        contains: [
          "Idiomas do jogo",
          "Idioma do jogo",
          "Idioma extra",
          "opções adicionais de idioma",
          "Nada é modificado, reempacotado",
        ],
        absent: [
          "Local do jogo",
          "Local extra",
          "localizações adicionais",
          "Nada é corrigido",
        ],
      },
      he: {
        contains: [
          "מרשם השפות המשותף",
          "כאשר יוצאת גרסה חדשה",
          "התקינו",
          "קלפים ביד ברוסית",
          "איפה הוא מותקן?",
          "גופן גיבוי CJK סיני",
        ],
        absent: [
          "רישום השפות",
          "כאשר יוצא גרסה",
          "יד המשחק",
          "בכל בנייה",
          "אין טבלת משחק",
          "איפה הוא מתקין",
        ],
      },
      de: {
        contains: [
          "Sprachauswahl mit zusätzlichen Sprachen",
          "Kartenhand auf Russisch",
        ],
        absent: ["zusätzlichen Lokalen", "Spielhand auf Russisch"],
      },
      fr: {
        contains: [
          "réempaqueté",
          "Sélecteur de langue avec des langues supplémentaires",
          "pour votre langue",
        ],
        absent: [
          "reconditionné",
          "avec des localisations supplémentaires",
          "avec votre langue",
        ],
      },
      es: {
        contains: [
          "Lobby local en ruso",
          "con más opciones",
          "Todos los lanzamientos",
          "el emparejamiento",
        ],
        absent: [
          "Sala local en ruso",
          "localizaciones adicionales",
          "Todas las versiones",
          "las partidas",
        ],
      },
      it: {
        contains: [
          "Lingua del gioco",
          "Lingua aggiuntiva",
          "lingue aggiuntive",
          "La mod cambia solo il testo",
        ],
        absent: [
          "Locale del gioco",
          "Locale extra",
          "localizzazioni aggiuntive",
          "La mod modifica",
          "Controlli di integrità SHA-256",
        ],
      },
      ja: {
        contains: ["ランタイムでの言語切り替え"],
        absent: ["ランタイム言語切り替え"],
      },
      "zh-CN": {
        contains: ["Steam 的完整性验证不会清除翻译内容"],
        absent: ["Steam 验证完整性不会清除翻译内容"],
      },
      "zh-TW": {
        contains: [
          "Steam 的完整性驗證不會清除翻譯",
          "使用管理器安裝執行階段",
          "實際運作中的遊戲畫面",
          "執行環境就會繼續運作",
        ],
        absent: [
          "Steam 驗證完整性不會清除翻譯",
          "使用管理器安裝運行時",
          "實際運行中的遊戲畫面",
          "運行環境就會繼續運作",
        ],
      },
      ko: {
        contains: ["목업이 아닙니다", "대전 손패"],
        absent: ["모크업이 아닙니다", "매치 핸드"],
      },
      be: {
        contains: [
          "Лакальнае лобі на рускай мове",
          "дадатковымі лакалізацыямі",
          "не завершана",
          "з новага рэлізу",
          "Усе спасылкі ў футэры",
        ],
        absent: [
          "Мясцовая лоббі",
          "дадатковымі рэгіёнамі",
          "не завершаная",
          "з новага рэліз;",
          "звязана ў футэры",
        ],
      },
      uk: {
        contains: [
          "порядку попиту в Steam",
          "якщо тільки папка гри не захищена",
        ],
        absent: [
          "порядку вимог Steam",
          "якщо лише папка гри",
          "не впливає на гру",
        ],
      },
      pl: {
        contains: ["Folder Munchkin_Data pozostaje nietknięty"],
        absent: ["Plik Munchkin_Data pozostaje nietknięty"],
      },
      ru: {
        contains: ["Что, если правообладатели", "Создано на TypeScript"],
        absent: ["Что если правообладатели", "Создано с TypeScript"],
      },
    };
    for (const [code, check] of Object.entries(checks)) {
      await openLocale(page, code as LocaleCode);
      const text = (await page.locator("body").textContent()) ?? "";
      for (const snippet of check.contains) {
        expect(text, `${code} missing: ${snippet}`).toContain(snippet);
      }
      for (const snippet of check.absent) {
        expect(text, `${code} stale: ${snippet}`).not.toContain(snippet);
      }
    }
  });
});
