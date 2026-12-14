#!/usr/bin/env node
/**
 * Language distribution of Steam reviews (public demand proxy).
 *
 * Steam does not publish per-game country stats. What is public: every review
 * has a `language` field, and the reviews API is paginated. Counting those
 * languages is the closest free proxy for "who plays and in which language".
 *
 * Usage:
 *   node tools/stats/steam_reviews_languages.mts
 *   node tools/stats/steam_reviews_languages.mts --appid 1722860 --max-pages 50
 *   node tools/stats/steam_reviews_languages.mts --json
 *
 * Notes:
 * - Steam must be reachable (in some networks store.steampowered.com is reset);
 * - the API returns ~100 reviews per page and a cursor; we stop when the cursor
 *   stops changing or `--max-pages` is reached;
 * - only the language is read, no review text is stored.
 */
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const get = (name: string, fallback?: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const appId = get("appid", "1722860") ?? "1722860";
const maxPages = Number(get("max-pages", "40"));
const asJson = args.includes("--json");
const pageSize = 100;

export interface ReviewLanguageCount {
  language: string;
  reviews: number;
  share: number;
}

/** Pure aggregation, so it can be unit-tested without the network. */
export function aggregateLanguages(
  reviews: ReadonlyArray<{ language?: string }>,
): ReviewLanguageCount[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const review of reviews) {
    const language = (review.language ?? "unknown").trim() || "unknown";
    counts.set(language, (counts.get(language) ?? 0) + 1);
    total += 1;
  }
  return [...counts.entries()]
    .map(([language, count]) => ({
      language,
      reviews: count,
      share: total === 0 ? 0 : Number(((count / total) * 100).toFixed(2)),
    }))
    .sort((left, right) => right.reviews - left.reviews);
}

async function fetchPage(
  cursor: string,
): Promise<{ reviews: unknown[]; next: string }> {
  const url = new URL(`https://store.steampowered.com/appreviews/${appId}`);
  url.searchParams.set("json", "1");
  url.searchParams.set("language", "all");
  url.searchParams.set("filter", "all");
  url.searchParams.set("num_per_page", String(pageSize));
  url.searchParams.set("purchase_type", "all");
  if (cursor) url.searchParams.set("cursor", cursor);

  const response = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (munchkin-multilang demand research)",
    },
  });
  if (!response.ok)
    throw new Error(`HTTP ${response.status} for ${url.pathname}`);
  const body = (await response.json()) as {
    success: number;
    reviews?: unknown[];
    cursor?: string;
  };
  return { reviews: body.reviews ?? [], next: body.cursor ?? "" };
}

async function main(): Promise<number> {
  const collected: Array<{ language?: string }> = [];
  let cursor = "*";
  let pages = 0;

  while (pages < maxPages) {
    let page: { reviews: unknown[]; next: string };
    try {
      page = await fetchPage(cursor);
    } catch (error) {
      console.error(
        `fetch failed on page ${pages + 1}: ${(error as Error).message}`,
      );
      console.error(
        "Steam may be unreachable from this network; retry via a network where it works.",
      );
      return 2;
    }
    if (page.reviews.length === 0) break;
    for (const review of page.reviews)
      collected.push(review as { language?: string });
    pages += 1;
    if (!page.next || page.next === cursor) break;
    cursor = page.next;
    await sleep(250);
  }

  if (collected.length === 0) {
    console.error("no reviews returned");
    return 1;
  }

  const rows = aggregateLanguages(collected);
  if (asJson) {
    console.log(
      JSON.stringify(
        { appId, reviews: collected.length, pages, rows },
        null,
        2,
      ),
    );
    return 0;
  }

  console.log(
    `app ${appId}: ${collected.length} reviews over ${pages} page(s)`,
  );
  console.log("language      reviews   share");
  for (const row of rows) {
    console.log(
      `${row.language.padEnd(12)} ${String(row.reviews).padStart(7)}  ${row.share.toFixed(2).padStart(6)}%`,
    );
  }
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  process.exitCode = await main();
}
