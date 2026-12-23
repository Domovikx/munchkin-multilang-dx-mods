import { describe, expect, it } from "vitest";
import {
  DEEP_LINK_ATTEMPT_MS,
  deepLinkTimerDelayMs,
  initialDeepLinkAttempt,
  reduceDeepLinkAttempt,
} from "./deep-link-attempt";

describe("deep link attempt feedback", () => {
  it("starts immediately on click and shows fallback when the timer expires", () => {
    const clicked = reduceDeepLinkAttempt(initialDeepLinkAttempt, {
      type: "click",
      at: 1000,
    });
    expect(clicked).toEqual({ phase: "pending", clickedAt: 1000 });
    expect(deepLinkTimerDelayMs(clicked, 1000)).toBe(DEEP_LINK_ATTEMPT_MS);
    expect(deepLinkTimerDelayMs(clicked, 1400)).toBe(
      DEEP_LINK_ATTEMPT_MS - 400,
    );

    expect(
      reduceDeepLinkAttempt(clicked, {
        type: "timer",
        at: 1000 + DEEP_LINK_ATTEMPT_MS - 1,
      }).phase,
    ).toBe("pending");
    expect(
      reduceDeepLinkAttempt(clicked, {
        type: "timer",
        at: 1000 + DEEP_LINK_ATTEMPT_MS,
      }).phase,
    ).toBe("fallback");
  });

  it("cancels the timer on blur and shows fallback on focus, even after a long wait", () => {
    const pending = reduceDeepLinkAttempt(initialDeepLinkAttempt, {
      type: "click",
      at: 1000,
    });
    const left = reduceDeepLinkAttempt(pending, { type: "blur", at: 1200 });
    expect(left).toEqual({ phase: "left", clickedAt: 1000 });
    expect(deepLinkTimerDelayMs(left, 1300)).toBeNull();

    // A long time in a browser/OS dialog must not swallow the fallback.
    const returned = reduceDeepLinkAttempt(left, {
      type: "focus",
      at: 60_000,
    });
    expect(returned.phase).toBe("fallback");

    // A timer event arriving late while handoff/fallback is active is ignored.
    expect(
      reduceDeepLinkAttempt(returned, { type: "timer", at: 60_000 }).phase,
    ).toBe("fallback");
    expect(
      reduceDeepLinkAttempt(left, { type: "timer", at: 60_000 }).phase,
    ).toBe("left");
  });

  it("ignores focus/blur/timer events that do not follow a pending click", () => {
    expect(
      reduceDeepLinkAttempt(initialDeepLinkAttempt, { type: "blur", at: 100 }),
    ).toEqual(initialDeepLinkAttempt);
    expect(
      reduceDeepLinkAttempt(initialDeepLinkAttempt, { type: "focus", at: 100 }),
    ).toEqual(initialDeepLinkAttempt);
    expect(
      reduceDeepLinkAttempt(initialDeepLinkAttempt, { type: "timer", at: 100 }),
    ).toEqual(initialDeepLinkAttempt);
  });

  it("restarts cleanly on repeat clicks and resets on href change", () => {
    const first = reduceDeepLinkAttempt(initialDeepLinkAttempt, {
      type: "click",
      at: 1000,
    });
    const fallback = reduceDeepLinkAttempt(first, {
      type: "timer",
      at: 1000 + DEEP_LINK_ATTEMPT_MS,
    });
    expect(fallback.phase).toBe("fallback");

    const again = reduceDeepLinkAttempt(fallback, {
      type: "click",
      at: 5000,
    });
    expect(again).toEqual({ phase: "pending", clickedAt: 5000 });
    expect(reduceDeepLinkAttempt(again, { type: "reset" })).toEqual(
      initialDeepLinkAttempt,
    );
  });

  it("does not hide fallback on a late blur/focus after it is already shown", () => {
    const pending = reduceDeepLinkAttempt(initialDeepLinkAttempt, {
      type: "click",
      at: 1000,
    });
    const fallback = reduceDeepLinkAttempt(pending, {
      type: "timer",
      at: 1000 + DEEP_LINK_ATTEMPT_MS,
    });
    expect(
      reduceDeepLinkAttempt(fallback, { type: "blur", at: 4000 }).phase,
    ).toBe("fallback");
    expect(
      reduceDeepLinkAttempt(fallback, { type: "focus", at: 4500 }).phase,
    ).toBe("fallback");
  });
});
