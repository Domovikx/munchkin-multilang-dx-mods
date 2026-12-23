/**
 * Client-side feedback state machine for custom-protocol links
 * (`munchkin-multilang://...`) on the landing page.
 *
 * Browsers expose no API to check whether a custom scheme is registered or
 * whether launching it worked. The page only has indirect signals:
 * - `click` -> immediate "opening" status;
 * - `blur` / hidden document -> focus may have moved to the manager (or a
 *   browser/OS dialog); the timeout is cancelled;
 * - `focus` / visible after leaving -> fallback guidance (conditional copy);
 * - timer expiry while still on the page -> fallback guidance.
 *
 * Fallback copy must stay conditional ("Nothing opened? ...") because a
 * system protocol dialog or a slow launch can still be in flight.
 */
export const DEEP_LINK_ATTEMPT_MS = 1500;

export type DeepLinkAttemptPhase = "idle" | "pending" | "left" | "fallback";

export interface DeepLinkAttemptState {
  readonly phase: DeepLinkAttemptPhase;
  readonly clickedAt: number | null;
}

export type DeepLinkAttemptEvent =
  | { readonly type: "click"; readonly at: number }
  | { readonly type: "blur"; readonly at: number }
  | { readonly type: "focus"; readonly at: number }
  | { readonly type: "timer"; readonly at: number }
  | { readonly type: "reset" };

export const initialDeepLinkAttempt: DeepLinkAttemptState = {
  phase: "idle",
  clickedAt: null,
};

export function reduceDeepLinkAttempt(
  state: DeepLinkAttemptState,
  event: DeepLinkAttemptEvent,
): DeepLinkAttemptState {
  switch (event.type) {
    case "reset":
      return initialDeepLinkAttempt;
    case "click":
      return { phase: "pending", clickedAt: event.at };
    case "blur":
      return state.phase === "pending"
        ? { phase: "left", clickedAt: state.clickedAt }
        : state;
    case "focus":
      return state.phase === "left"
        ? { phase: "fallback", clickedAt: state.clickedAt }
        : state;
    case "timer":
      if (state.phase !== "pending" || state.clickedAt === null) return state;
      return event.at >= state.clickedAt + DEEP_LINK_ATTEMPT_MS
        ? { phase: "fallback", clickedAt: state.clickedAt }
        : state;
  }
}

/** Milliseconds until the pending timeout should fire, or null when idle. */
export function deepLinkTimerDelayMs(
  state: DeepLinkAttemptState,
  now: number,
): number | null {
  if (state.phase !== "pending" || state.clickedAt === null) return null;
  return Math.max(0, state.clickedAt + DEEP_LINK_ATTEMPT_MS - now);
}
