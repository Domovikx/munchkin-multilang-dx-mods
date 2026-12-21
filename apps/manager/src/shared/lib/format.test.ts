import { describe, expect, it } from "vitest";
import {
  clampPercent,
  formatBytes,
  formatEta,
  formatInteger,
  formatPercent,
  progressOf,
  shortTag,
  updateDownloadRate,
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

  it("computes download speed and ETA from progress events", () => {
    const first = updateDownloadRate(
      null,
      { phase: "download", current: 100, total: 1000 },
      0,
    );
    expect(first).toEqual({
      startedAt: 0,
      startBytes: 100,
      bytesPerSecond: 0,
      etaSeconds: null,
    });
    const second = updateDownloadRate(
      first,
      { phase: "download", current: 300, total: 1000 },
      2000,
    );
    expect(second?.bytesPerSecond).toBe(100);
    expect(second?.etaSeconds).toBe(7);
    expect(
      updateDownloadRate(
        first,
        { phase: "download", current: 300, total: 1000 },
        0,
      ),
    ).toEqual(first);
    expect(
      updateDownloadRate(
        first,
        { phase: "extract", current: 1, total: 2 },
        2000,
      ),
    ).toBeNull();
    expect(
      updateDownloadRate(
        first,
        { phase: "download", current: 1, total: 0 },
        2000,
      ),
    ).toBeNull();
  });

  it("formats ETA durations compactly", () => {
    expect(formatEta(null)).toBeNull();
    expect(formatEta(-1)).toBeNull();
    expect(formatEta(0)).toBe("0s");
    expect(formatEta(12.2)).toBe("13s");
    expect(formatEta(59.1)).toBe("1m");
    expect(formatEta(60)).toBe("1m");
    expect(formatEta(125)).toBe("2m 5s");
    expect(formatEta(3660)).toBe("1h 1m");
    expect(formatEta(7200)).toBe("2h");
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
