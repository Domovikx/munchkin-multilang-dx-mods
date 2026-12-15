import { describe, expect, it } from "vitest";
import { formatDate, formatFileSize, formatPercent } from "./format";

describe("locale formatting", () => {
  it("formats coverage percentages without losing tiny values", () => {
    expect(formatPercent("en", 1)).toBe("100%");
    expect(formatPercent("en", 0.05)).toMatch(/5(\.0)?%/);
    expect(formatPercent("ru", 0.993)).toMatch(/99/);
    // Near-complete coverage must not round up to a misleading 100%.
    expect(formatPercent("en", 0.9987)).toBe("99.9%");
    expect(formatPercent("en", 0.993)).toBe("99.3%");
  });

  it("formats release sizes with a unit", () => {
    expect(formatFileSize("en", 12 * 1024 * 1024)).toMatch(/12(\.0)? MB/);
    expect(formatFileSize("en", 2 * 1024 * 1024 * 1024)).toMatch(/GB/);
  });

  it("formats UTC release timestamps", () => {
    expect(formatDate("en", "2026-12-15T14:30:00Z")).toContain("2026");
    expect(formatDate("en", "not-a-date")).toBe("not-a-date");
  });
});
