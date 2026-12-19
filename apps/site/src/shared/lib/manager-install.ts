import { useEffect, useRef } from "react";

export interface ManagerInstallTarget {
  readonly url: string;
  readonly asset: string;
}

/**
 * Deep link opens the manager and starts installation when it is already
 * installed. When no handler takes focus (first visit), fall back to the
 * portable manager download so one button still works for everyone.
 * A handler that is registered but broken (missing/renamed exe) returns focus
 * to the tab shortly afterwards; that also triggers the download fallback.
 */
export function useManagerInstall(target: ManagerInstallTarget | null) {
  const cleanupRef = useRef<() => void>(() => {});
  useEffect(() => () => cleanupRef.current(), []);

  return () => {
    if (!target) return;
    cleanupRef.current();
    let fallbackTimer: number | null = null;
    let focusTimer: number | null = null;

    const cleanup = () => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      fallbackTimer = null;
      focusTimer = null;
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanupRef.current = () => {};
    };

    const downloadManager = () => {
      cleanup();
      if (document.hidden) return;
      const link = document.createElement("a");
      link.href = target.url;
      link.download = target.asset;
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
    };

    const onFocus = () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      focusTimer = null;
      downloadManager();
    };

    const onBlur = () => {
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      // If the protocol prompt was cancelled or the app failed to start,
      // focus returns to the tab and we download the manager as fallback.
      window.addEventListener("focus", onFocus, { once: true });
      focusTimer = window.setTimeout(cleanup, 4000);
    };

    const onVisibility = () => {
      if (document.hidden) cleanup();
    };

    window.addEventListener("blur", onBlur, { once: true });
    document.addEventListener("visibilitychange", onVisibility);
    cleanupRef.current = cleanup;
    fallbackTimer = window.setTimeout(downloadManager, 1600);
  };
}
