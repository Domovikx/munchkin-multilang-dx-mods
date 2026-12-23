import { useCallback, useEffect, useReducer, type MouseEvent } from "react";
import {
  deepLinkTimerDelayMs,
  initialDeepLinkAttempt,
  reduceDeepLinkAttempt,
  type DeepLinkAttemptPhase,
} from "./deep-link-attempt";

export interface DeepLinkAttemptBinding {
  readonly phase: DeepLinkAttemptPhase;
  /** True once the fallback guidance should be visible. */
  readonly showFallback: boolean;
  /** Attach to the anchor's onClick; never calls preventDefault. */
  readonly handleClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Drives fallback feedback for an external custom-protocol anchor.
 * Resets when `resetKey` changes (for example a href or locale update).
 */
export function useDeepLinkAttempt(resetKey: string): DeepLinkAttemptBinding {
  const [attempt, dispatch] = useReducer(
    reduceDeepLinkAttempt,
    initialDeepLinkAttempt,
  );

  useEffect(() => {
    dispatch({ type: "reset" });
  }, [resetKey]);

  useEffect(() => {
    const onBlur = () => dispatch({ type: "blur", at: Date.now() });
    const onFocus = () => dispatch({ type: "focus", at: Date.now() });
    const onVisibilityChange = () => {
      const type = document.visibilityState === "hidden" ? "blur" : "focus";
      dispatch({ type, at: Date.now() });
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const delay = deepLinkTimerDelayMs(attempt, Date.now());
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      dispatch({ type: "timer", at: Date.now() });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [attempt]);

  const handleClick = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    // Only a plain primary click/Enter starts the attempt; modified clicks
    // (new tab, context menu, copy link) keep their native behavior untouched.
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    dispatch({ type: "click", at: Date.now() });
  }, []);

  return {
    phase: attempt.phase,
    showFallback: attempt.phase === "fallback",
    handleClick,
  };
}
