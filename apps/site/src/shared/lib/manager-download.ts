export const MANAGER_DOWNLOAD_STORAGE_KEY =
  "munchkin-multilang.site.manager-download";
const MANAGER_DOWNLOAD_EVENT = "munchkin-multilang:manager-download";

export interface ManagerDownloadRecord {
  readonly asset: string;
  readonly downloadedAt: number;
}

/** Pure parser for the localStorage record (missing/mismatched asset -> null). */
export function parseManagerDownload(
  raw: string | null,
  asset: string,
): ManagerDownloadRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (
      record.asset !== asset ||
      typeof record.downloadedAt !== "number" ||
      !Number.isFinite(record.downloadedAt)
    ) {
      return null;
    }
    return { asset, downloadedAt: record.downloadedAt };
  } catch {
    return null;
  }
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readManagerDownload(
  asset: string,
): ManagerDownloadRecord | null {
  const store = storage();
  if (!store) return null;
  try {
    return parseManagerDownload(
      store.getItem(MANAGER_DOWNLOAD_STORAGE_KEY),
      asset,
    );
  } catch {
    return null;
  }
}

/** Remember that this browser started downloading the current release asset. */
export function markManagerDownloaded(
  asset: string,
  now = Date.now(),
): ManagerDownloadRecord | null {
  const store = storage();
  if (!store) return null;
  const record: ManagerDownloadRecord = { asset, downloadedAt: now };
  try {
    store.setItem(MANAGER_DOWNLOAD_STORAGE_KEY, JSON.stringify(record));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(MANAGER_DOWNLOAD_EVENT));
    }
    return record;
  } catch {
    return null;
  }
}

/** Subscribe to download-state changes in this tab and in other tabs. */
export function subscribeManagerDownload(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MANAGER_DOWNLOAD_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener(MANAGER_DOWNLOAD_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(MANAGER_DOWNLOAD_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
