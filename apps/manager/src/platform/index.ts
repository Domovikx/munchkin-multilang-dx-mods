import { createMockBackend } from "./mock";
import { createTauriBackend } from "./tauri";
import type { ManagerBackend } from "./types";

export type { ManagerBackend } from "./types";
export { createMockBackend } from "./mock";
export { createTauriBackend } from "./tauri";

export function createBackend(): ManagerBackend {
  const query =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : null;
  const forceMock =
    query?.get("mock") === "1" ||
    (import.meta.env && import.meta.env.VITE_MANAGER_MOCK === "1");
  const isTauri =
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);
  return !forceMock && isTauri ? createTauriBackend() : createMockBackend();
}
