import { describe, expect, it } from "vitest";
import type { ManifestLanguage, ReleaseManifest } from "../shared/api/types";
import {
  MAX_DEEP_LINK_LENGTH,
  normalizeLanguageCode,
  parseDeepLink,
  resolveDeepLinkLanguage,
} from "./deep-link";

function manifestWith(codes: readonly string[]): ReleaseManifest {
  return {
    schemaVersion: 1,
    tag: "v2026.12.15-1430",
    gameBuildMin: "22202510",
    gameBuildMax: "22202510",
    mainArchive: {
      url: "releases/download/v2026.12.15-1430/main.7z",
      size: 10,
      sha256: "a".repeat(64),
    },
    manager: {
      asset: "MunchkinMultilang-Manager-v2026.12.15-1430.exe",
      version: "2026.12.15-t1430",
    },
    languages: codes.map<ManifestLanguage>((code) => ({
      code,
      lines: 3071,
      translated: 100,
    })),
    notes: "test",
  };
}

describe("parseDeepLink", () => {
  it("parses install without lang", () => {
    expect(parseDeepLink("munchkin-multilang://install")).toEqual({
      action: "install",
      lang: null,
    });
  });

  it("parses install with lang", () => {
    expect(parseDeepLink("munchkin-multilang://install?lang=de")).toEqual({
      action: "install",
      lang: "de",
    });
  });

  it("accepts the triple-slash form and a trailing slash", () => {
    expect(parseDeepLink("munchkin-multilang:///install?lang=ru")).toEqual({
      action: "install",
      lang: "ru",
    });
    expect(parseDeepLink("munchkin-multilang://install/")).toEqual({
      action: "install",
      lang: null,
    });
    expect(parseDeepLink("munchkin-multilang:///uninstall/")).toEqual({
      action: "uninstall",
    });
  });

  it("is case-insensitive for scheme, action and maps lang to canonical code", () => {
    expect(parseDeepLink("MUNCHKIN-MULTILANG://INSTALL?lang=ZH-cn")).toEqual({
      action: "install",
      lang: "zh-CN",
    });
    expect(parseDeepLink("Munchkin-Multilang://Install?lang=pt-br")).toEqual({
      action: "install",
      lang: "pt-BR",
    });
    expect(parseDeepLink("munchkin-multilang://Uninstall")).toEqual({
      action: "uninstall",
    });
  });

  it("parses uninstall and ignores query parameters", () => {
    expect(
      parseDeepLink("munchkin-multilang://uninstall?lang=de&purge=1"),
    ).toEqual({ action: "uninstall" });
  });

  it("keeps the link valid with lang=null for unknown, english or malformed lang", () => {
    for (const lang of [
      "xx",
      "en",
      "EN",
      "de_DE",
      "d",
      "de-12345",
      "",
      "%20",
    ]) {
      expect(
        parseDeepLink(`munchkin-multilang://install?lang=${lang}`),
      ).toEqual({ action: "install", lang: null });
    }
  });

  it("rejects foreign schemes", () => {
    for (const raw of [
      "https://evil.test/install?lang=de",
      "http://munchkin-multilang/install",
      "file:///C:/Windows/System32/calc.exe",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "munchkin-multilang:install",
    ]) {
      expect(parseDeepLink(raw), raw).toBeNull();
    }
  });

  it("rejects unknown routes and extra path segments", () => {
    for (const raw of [
      "munchkin-multilang://delete",
      "munchkin-multilang://",
      "munchkin-multilang:///",
      "munchkin-multilang://install/extra",
      "munchkin-multilang:///install/extra",
      "munchkin-multilang://uninstall/force",
    ]) {
      expect(parseDeepLink(raw), raw).toBeNull();
    }
  });

  it("rejects empty, overlong, whitespace, control chars, credentials and hashes", () => {
    expect(parseDeepLink("")).toBeNull();
    expect(
      parseDeepLink(
        `munchkin-multilang://install?x=${"a".repeat(MAX_DEEP_LINK_LENGTH)}`,
      ),
    ).toBeNull();
    expect(parseDeepLink(" munchkin-multilang://install")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://install ")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://install\n")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://install\u0000")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://user@install")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://install:80")).toBeNull();
    expect(parseDeepLink("munchkin-multilang://install#frag")).toBeNull();
  });
});

describe("normalizeLanguageCode", () => {
  it("returns canonical registry codes and rejects english/unknown", () => {
    expect(normalizeLanguageCode(" de ")).toBe("de");
    expect(normalizeLanguageCode("zh-cn")).toBe("zh-CN");
    expect(normalizeLanguageCode("PT-br")).toBe("pt-BR");
    expect(normalizeLanguageCode("en")).toBeNull();
    expect(normalizeLanguageCode("xx")).toBeNull();
    expect(normalizeLanguageCode(null)).toBeNull();
  });
});

describe("resolveDeepLinkLanguage", () => {
  const request = { action: "install", lang: "de" } as const;

  it("uses the requested language when present in the manifest", () => {
    expect(
      resolveDeepLinkLanguage(
        request,
        manifestWith(["ru", "de", "ja"]),
        "zh-CN",
      ),
    ).toBe("de");
  });

  it("falls back to current selection when requested is not in the manifest", () => {
    expect(
      resolveDeepLinkLanguage(request, manifestWith(["ru", "zh-CN"]), "zh-CN"),
    ).toBe("zh-CN");
  });

  it("falls back to the first manifest language when neither matches", () => {
    expect(
      resolveDeepLinkLanguage(request, manifestWith(["ru", "ja"]), "fr"),
    ).toBe("ru");
  });

  it("keeps the current selection for install without lang or uninstall", () => {
    expect(
      resolveDeepLinkLanguage(
        { action: "install", lang: null },
        manifestWith(["ru", "de"]),
        "de",
      ),
    ).toBe("de");
    expect(
      resolveDeepLinkLanguage(
        { action: "uninstall" },
        manifestWith(["ru", "de"]),
        "de",
      ),
    ).toBe("de");
    expect(
      resolveDeepLinkLanguage(
        { action: "install", lang: null },
        manifestWith(["ru", "de"]),
        "auto",
      ),
    ).toBe("auto");
  });

  it("uses the requested registry language when no manifest is available", () => {
    expect(resolveDeepLinkLanguage(request, null, "zh-CN")).toBe("de");
    expect(resolveDeepLinkLanguage(request, undefined, null)).toBe("de");
  });

  it("keeps current or registry fallback without manifest when requested is missing", () => {
    expect(
      resolveDeepLinkLanguage({ action: "install", lang: null }, null, "zh-CN"),
    ).toBe("zh-CN");
    expect(
      resolveDeepLinkLanguage({ action: "install", lang: null }, null, null),
    ).toBe("zh-CN");
  });

  it("uses the requested registry language over current when no manifest", () => {
    expect(resolveDeepLinkLanguage(request, null, "ru")).toBe("de");
  });
});
