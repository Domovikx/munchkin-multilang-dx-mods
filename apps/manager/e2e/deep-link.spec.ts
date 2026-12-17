import { expect, test, type Page } from "@playwright/test";
import { openApp, waitForGameLoaded } from "./helpers";

interface MockBridge {
  calls: Array<{ name: string; args?: unknown }>;
  snapshot: () => {
    installed: boolean;
    language: string | null;
    installedLanguages: string[];
  };
  deepLink: (url: string) => void;
}

async function injectDeepLink(page: Page, url: string): Promise<void> {
  await page.evaluate((link) => {
    (
      window as unknown as { __managerMock?: MockBridge }
    ).__managerMock?.deepLink(link);
  }, url);
}

async function mockCalls(
  page: Page,
): Promise<Array<{ name: string; args?: unknown }>> {
  return page.evaluate(
    () =>
      (window as unknown as { __managerMock?: MockBridge }).__managerMock
        ?.calls ?? [],
  );
}

async function mockSnapshot(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as { __managerMock?: MockBridge }
    ).__managerMock?.snapshot(),
  );
}

test.describe("manager deep links (mock)", () => {
  test("seeded install deep link selects the requested language and installs", async ({
    page,
  }) => {
    await openApp(page, undefined, {
      mockDeepLink: "munchkin-multilang://install?lang=de",
    });

    await expect(page.getByTestId("LanguageGrid--option-de")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "de",
    );
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Installed: 8 files",
    );
    const snapshot = await mockSnapshot(page);
    expect(snapshot?.installed).toBe(true);
    expect(snapshot?.language).toBe("de");
    const installCalls = (await mockCalls(page)).filter(
      (call) => call.name === "install_mod",
    );
    expect(installCalls).toHaveLength(1);
    expect(installCalls[0]?.args).toMatchObject({ language: "de" });
  });

  test("injected install deep link after boot selects the language and installs automatically", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);
    await expect(
      page.getByTestId("LanguageGrid--option-zh-CN"),
    ).toHaveAttribute("aria-checked", "true");

    await injectDeepLink(page, "munchkin-multilang://install?lang=de");

    await expect(page.getByTestId("LanguageGrid--option-de")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("GameCard--active-language")).toHaveText(
      "de",
    );
    await expect(page.getByTestId("LogPanel")).toContainText(
      "Installed: 8 files",
    );
    const snapshot = await mockSnapshot(page);
    expect(snapshot?.installed).toBe(true);
    expect(snapshot?.language).toBe("de");
  });

  test("uninstall deep link opens confirmation; cancel keeps the mod, confirm removes it", async ({
    page,
  }) => {
    await openApp(page, "installed");
    await waitForGameLoaded(page);
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
    );
    expect((await mockSnapshot(page))?.installed).toBe(true);

    await injectDeepLink(page, "munchkin-multilang://uninstall");
    await expect(page.getByTestId("ConfirmDialog")).toBeVisible();
    // Nothing is deleted before confirmation.
    expect((await mockSnapshot(page))?.installed).toBe(true);

    await page.getByTestId("ConfirmDialog--cancel").click();
    await expect(page.getByTestId("ConfirmDialog")).toHaveCount(0);
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
    );
    expect((await mockSnapshot(page))?.installed).toBe(true);
    expect(
      (await mockCalls(page)).some((call) => call.name === "uninstall_mod"),
    ).toBe(false);

    await injectDeepLink(page, "munchkin-multilang://uninstall");
    await expect(page.getByTestId("ConfirmDialog")).toBeVisible();
    await page.getByTestId("ConfirmDialog--confirm").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    await expect(page.getByTestId("LogPanel")).toContainText("Mod removed");
    expect((await mockSnapshot(page))?.installed).toBe(false);
  });

  test("deep link during a busy operation waits and the latest pending link wins", async ({
    page,
  }) => {
    await openApp(page);
    await waitForGameLoaded(page);

    await page.evaluate(() => {
      const button = document.querySelector(
        '[data-testid="ActionPanel--primary"]',
      ) as HTMLButtonElement | null;
      button?.click();
      const mock = (window as unknown as { __managerMock?: MockBridge })
        .__managerMock;
      mock?.deepLink("munchkin-multilang://install?lang=ru");
      mock?.deepLink("munchkin-multilang://uninstall");
    });

    // The manual install (default language) finishes first.
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      { timeout: 10_000 },
    );
    // The queued uninstall opens confirmation only after the operation settled.
    await expect(page.getByTestId("ConfirmDialog")).toBeVisible();
    const calls = await mockCalls(page);
    expect(calls.filter((call) => call.name === "install_mod")).toHaveLength(1);
    expect(
      calls.filter((call) => call.name === "install_mod")[0]?.args,
    ).toMatchObject({ language: "zh-CN" });
    expect(calls.some((call) => call.name === "uninstall_mod")).toBe(false);

    await page.getByTestId("ConfirmDialog--cancel").click();
    await expect(page.getByTestId("ConfirmDialog")).toHaveCount(0);
    expect((await mockSnapshot(page))?.installed).toBe(true);
  });

  test("invalid and foreign deep links are ignored and the app stays functional", async ({
    page,
  }) => {
    await openApp(page, undefined, {
      mockDeepLink: "https://evil.test/install?lang=de",
    });
    await waitForGameLoaded(page);
    await expect(page.getByTestId("ConfirmDialog")).toHaveCount(0);
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    await expect(
      page.getByTestId("LanguageGrid--option-zh-CN"),
    ).toHaveAttribute("aria-checked", "true");
    expect(await mockCalls(page)).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "install_mod" }),
        expect.objectContaining({ name: "uninstall_mod" }),
      ]),
    );

    for (const invalid of [
      "munchkin-multilang://delete",
      "munchkin-multilang://install/extra",
      "javascript:alert(1)",
      "file:///C:/Windows/System32/calc.exe",
    ]) {
      await injectDeepLink(page, invalid);
    }
    await expect(page.getByTestId("ConfirmDialog")).toHaveCount(0);
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Not installed",
    );
    expect(
      (await mockCalls(page)).some((call) => call.name === "install_mod"),
    ).toBe(false);

    // Normal manual flow still works after invalid links.
    await page.getByTestId("ActionPanel--primary").click();
    await expect(page.getByTestId("GameCard--mod-status")).toHaveText(
      "Installed",
      { timeout: 10_000 },
    );
  });
});
