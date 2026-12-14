import assert from "node:assert/strict";
import test from "node:test";
import { aggregateLanguages } from "./steam_reviews_languages.mts";

test("aggregateLanguages: counts, shares and ordering", () => {
  const rows = aggregateLanguages([
    { language: "russian" },
    { language: "english" },
    { language: "russian" },
    { language: "schinese" },
    { language: "russian" },
    { language: "" },
  ]);

  assert.deepEqual(
    rows.map((row) => [row.language, row.reviews]),
    [
      ["russian", 3],
      ["english", 1],
      ["schinese", 1],
      ["unknown", 1],
    ],
  );
  assert.equal(rows[0]?.share, 50);
  const totalShare = rows.reduce((sum, row) => sum + row.share, 0);
  assert.ok(
    Math.abs(totalShare - 100) < 0.1,
    `shares sum to ~100, got ${totalShare}`,
  );
});

test("aggregateLanguages: empty input", () => {
  assert.deepEqual(aggregateLanguages([]), []);
});
