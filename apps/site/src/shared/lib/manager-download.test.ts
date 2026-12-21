import { describe, expect, it } from "vitest";
import { parseManagerDownload } from "./manager-download";

describe("manager download record", () => {
  const asset = "MunchkinMultilang-Manager-v2026.12.21-0418.exe";

  it("accepts a matching asset record", () => {
    expect(
      parseManagerDownload(
        JSON.stringify({ asset, downloadedAt: 1700000000000 }),
        asset,
      ),
    ).toEqual({ asset, downloadedAt: 1700000000000 });
  });

  it("ignores another release asset so a new version can be downloaded", () => {
    expect(
      parseManagerDownload(
        JSON.stringify({
          asset: "MunchkinMultilang-Manager-v2026.12.20-1720.exe",
          downloadedAt: 1700000000000,
        }),
        asset,
      ),
    ).toBeNull();
  });

  it("rejects empty, malformed or invalid records", () => {
    expect(parseManagerDownload(null, asset)).toBeNull();
    expect(parseManagerDownload("", asset)).toBeNull();
    expect(parseManagerDownload("{bad json", asset)).toBeNull();
    expect(parseManagerDownload("{}", asset)).toBeNull();
    expect(
      parseManagerDownload(
        JSON.stringify({ asset, downloadedAt: "yesterday" }),
        asset,
      ),
    ).toBeNull();
    expect(
      parseManagerDownload(
        JSON.stringify({ asset, downloadedAt: Number.NaN }),
        asset,
      ),
    ).toBeNull();
  });
});
