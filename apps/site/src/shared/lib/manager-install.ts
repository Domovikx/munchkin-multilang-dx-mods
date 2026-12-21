import { useEffect, useRef, useState } from "react";
import { readManagerDownload } from "./manager-download";

export interface ManagerInstallTarget {
  readonly url: string;
  readonly asset: string;
}

export interface ManagerInstall {
  readonly onClick: () => void;
  readonly showFallback: boolean;
}

/**
 * Deep link opens the manager and starts installation when it is already
 * installed. If no handler takes focus (first visit, broken handler or a
 * missing exe), reveal an explicit download link instead of downloading
 * automatically: downloads must only happen after the user asks for them.
 */
export function useManagerInstall(
  target: ManagerInstallTarget | null,
): ManagerInstall {
  const [showFallback, setShowFallback] = useState(false);
  const cleanupRef = useRef<() => void>(() => {});
  useEffect(() => () => cleanupRef.current(), []);

  const onClick = () => {
    if (!target) return;
    cleanupRef.current();
    // A first-time visitor who clicks step 2 before downloading the manager
    // gets the guidance immediately instead of waiting for the timer.
    setShowFallback(readManagerDownload(target.asset) === null);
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

    const revealFallback = () => {
      cleanup();
      if (!document.hidden) setShowFallback(true);
    };

    const onFocus = () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
      focusTimer = null;
      // The tab regained focus quickly: either the protocol prompt was
      // dismissed or the handler failed to start. Offer the manual link.
      revealFallback();
    };

    const onBlur = () => {
      setShowFallback(false);
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      window.addEventListener("focus", onFocus, { once: true });
      focusTimer = window.setTimeout(cleanup, 4000);
    };

    const onVisibility = () => {
      if (document.hidden) {
        setShowFallback(false);
        cleanup();
      }
    };

    window.addEventListener("blur", onBlur, { once: true });
    document.addEventListener("visibilitychange", onVisibility);
    cleanupRef.current = cleanup;
    fallbackTimer = window.setTimeout(revealFallback, 1600);
  };

  return { onClick, showFallback };
}
