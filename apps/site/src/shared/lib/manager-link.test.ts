import { describe, expect, it } from "vitest";
import { MANAGER_PROTOCOL, managerDeepLink } from "./manager-link";

describe("manager deep links", () => {
  it("builds install links without lang for English and with lang otherwise", () => {
    expect(managerDeepLink("install")).toBe(`${MANAGER_PROTOCOL}://install`);
    expect(managerDeepLink("install", "en")).toBe(
      `${MANAGER_PROTOCOL}://install`,
    );
    expect(managerDeepLink("install", "ru")).toBe(
      `${MANAGER_PROTOCOL}://install?lang=ru`,
    );
    expect(managerDeepLink("install", "zh-CN")).toBe(
      `${MANAGER_PROTOCOL}://install?lang=zh-CN`,
    );
    expect(managerDeepLink("install", "pt-BR")).toBe(
      `${MANAGER_PROTOCOL}://install?lang=pt-BR`,
    );
  });

  it("builds the uninstall route without parameters", () => {
    expect(managerDeepLink("uninstall")).toBe(
      `${MANAGER_PROTOCOL}://uninstall`,
    );
    expect(managerDeepLink("uninstall", "ru")).toBe(
      `${MANAGER_PROTOCOL}://uninstall`,
    );
  });
});
