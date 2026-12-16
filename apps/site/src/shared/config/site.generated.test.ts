import { describe, expect, it } from "vitest";
import { LANGUAGE_REGISTRY } from "@munchkin-multilang/core";
import { SITE_DATA } from "./site";

describe("generated site data", () => {
  it("lists all 23 registry languages in registry order", () => {
    expect(SITE_DATA.languages).toHaveLength(23);
    expect(SITE_DATA.languages.map((entry) => entry.code)).toEqual(
      LANGUAGE_REGISTRY.map((entry) => entry.code),
    );
    expect(new Set(SITE_DATA.languages.map((entry) => entry.code)).size).toBe(
      23,
    );
  });

  it("has sane coverage values and a compiled table only when available", () => {
    const en = SITE_DATA.languages.find((entry) => entry.code === "en");
    expect(en?.coverage).toBe(1);
    for (const language of SITE_DATA.languages) {
      expect(language.coverage).toBeGreaterThanOrEqual(0);
      expect(language.coverage).toBeLessThanOrEqual(1);
      expect(language.po.total).toBeGreaterThan(0);
      expect(language.po.translated).toBeLessThanOrEqual(language.po.total);
      if (language.table) {
        expect(language.table.lines).toBeGreaterThan(0);
        expect(language.table.translated).toBeLessThanOrEqual(
          language.table.lines,
        );
      }
    }
  });

  it("exposes a release object or the honest null state without broken values", () => {
    if (SITE_DATA.release === null) {
      expect(SITE_DATA.release).toBeNull();
      return;
    }
    const release = SITE_DATA.release;
    expect(release.tag).toMatch(/^v\d{4}\.\d{2}\.\d{2}-\d{4}$/);
    expect(release.manager.url).toContain(release.tag);
    expect(release.archive.url).toContain(release.tag);
    expect(release.archive.size).toBeGreaterThan(0);
    expect(release.archive.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(release.manifestUrl).toContain(release.tag);
    expect(release.checksumsUrl).toContain(release.tag);
  });

  it("keeps screenshots local and sized", () => {
    expect(SITE_DATA.screenshots.length).toBeGreaterThanOrEqual(3);
    expect(SITE_DATA.screenshots.length).toBeLessThanOrEqual(12);
    for (const shot of SITE_DATA.screenshots) {
      expect(shot.file).toMatch(/^docs\/[a-z0-9-]+\.jpg$/);
      expect(shot.width).toBeGreaterThan(0);
      expect(shot.height).toBeGreaterThan(0);
    }
  });

  it("links are HTTPS and never point to a CDN", () => {
    for (const [name, url] of Object.entries(SITE_DATA.links)) {
      if (url === null) continue;
      expect(url, name).toMatch(/^https:\/\//);
      expect(url, name).not.toMatch(/cdn\.|unpkg|jsdelivr|googleapis/);
    }
    expect(SITE_DATA.contactEmail).toContain("@");
  });

  it("Steam guide stays gated by the legal GO line", () => {
    if (!SITE_DATA.legalGo) {
      expect(SITE_DATA.links.steamGuide).toBeNull();
    }
  });
});
