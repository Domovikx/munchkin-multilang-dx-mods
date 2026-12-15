import { describe, expect, it } from "vitest";
import {
  clampPercent,
  formatBytes,
  formatInteger,
  formatPercent,
  progressOf,
  shortTag,
} from "./format";
import { parseApiError } from "../api/errors";

describe("format helpers", () => {
  it("clamps and formats percentages", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(150)).toBe(100);
    expect(clampPercent(42.5)).toBe(42.5);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(0.5)).toBe("50%");
    expect(formatPercent(0.12345, 2)).toBe("12.35%");
    expect(formatPercent(2)).toBe("100%");
  });

  it("formats byte sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-10)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(48 * 1024 * 1024)).toBe("48 MB");
    expect(formatBytes(3 * 1024 * 1024 * 1024)).toBe("3 GB");
  });

  it("formats integers, tags and progress", () => {
    expect(formatInteger(3071)).toBe("3,071");
    expect(formatInteger(Number.NaN)).toBe("0");
    expect(shortTag("v2026.12.15-1430")).toBe("2026.12.15-1430");
    expect(shortTag(null)).toBe("—");
    expect(progressOf(1, 4)).toBe(25);
    expect(progressOf(1, 0)).toBe(0);
    expect(progressOf(10, 4)).toBe(100);
  });
});

describe("parseApiError", () => {
  it("parses typed backend error objects", () => {
    expect(
      parseApiError({
        code: "hash_mismatch",
        message: "bad hash",
        details: ["expected a", "got b"],
        path: "C:/x",
      }),
    ).toEqual({
      code: "hash_mismatch",
      message: "bad hash",
      details: ["expected a", "got b"],
      path: "C:/x",
    });
  });

  it("parses JSON strings, Error instances and plain strings", () => {
    expect(
      parseApiError('{"code":"network_error","message":"offline"}'),
    ).toEqual({ code: "network_error", message: "offline" });
    expect(parseApiError(new Error("boom"))).toEqual({
      code: "unknown_error",
      message: "boom",
    });
    expect(parseApiError("plain failure")).toEqual({
      code: "unknown_error",
      message: "plain failure",
    });
    expect(parseApiError(null).code).toBe("unknown_error");
  });
});
