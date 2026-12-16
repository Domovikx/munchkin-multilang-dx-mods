import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { joinBaseUrl } from "@munchkin-multilang/ui/assets";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { SITE_DATA } from "../../shared/config/site";
import { SCREENSHOT_ALT_KEYS } from "../../shared/config/screenshot-alts";
import type { SiteScreenshot } from "../../shared/config/site.types";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Screenshots.styles";

export const ROOT = "Screenshots";

const SHOTS = SITE_DATA.screenshots;
const LAST = SHOTS.length - 1;

export function Screenshots() {
  const { t } = useSiteI18n();
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Readonly<Record<string, boolean>>>({});
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  /** Target index for queued arrow/key presses; avoids stale state on rapid clicks. */
  const targetRef = useRef(0);
  /** Ignore intermediate scroll events while our own smooth scroll settles. */
  const programmatic = useRef(false);
  const settleRef = useRef<number | undefined>(undefined);

  const captionOf = (shot: SiteScreenshot): string =>
    t(SCREENSHOT_ALT_KEYS[shot.id] ?? "Main menu in Russian");

  const markLoaded = (id: string): void => {
    setLoaded((previous) =>
      previous[id] ? previous : { ...previous, [id]: true },
    );
  };

  const markIfComplete = (id: string, img: HTMLImageElement | null): void => {
    if (img?.complete && img.naturalWidth > 0) markLoaded(id);
  };

  const motion = (): ScrollBehavior =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";

  const goTo = (index: number): void => {
    const next = Math.max(0, Math.min(LAST, index));
    targetRef.current = next;
    setActive(next);
    const stage = stageRef.current;
    if (!stage) return;
    programmatic.current = true;
    if (settleRef.current !== undefined) window.clearTimeout(settleRef.current);
    settleRef.current = window.setTimeout(() => {
      programmatic.current = false;
    }, 700);
    stage.scrollTo({ left: next * stage.clientWidth, behavior: motion() });
  };

  const openAt = (index: number, opener: HTMLButtonElement): void => {
    targetRef.current = index;
    setActive(index);
    openerRef.current = opener;
    setOpen(true);
  };

  // User swipe/scroll updates the active slide; programmatic scroll is ignored.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let raf = 0;
    const onScroll = (): void => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (programmatic.current) return;
        const total = stage.clientWidth;
        if (!total) return;
        const index = Math.round(stage.scrollLeft / total);
        if (index >= 0 && index <= LAST) {
          targetRef.current = index;
          setActive((previous) => (previous === index ? previous : index));
        }
      });
    };
    stage.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stage.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      if (settleRef.current !== undefined)
        window.clearTimeout(settleRef.current);
    };
  }, []);

  // Resize: each slide is 100% wide, so keep the active slide aligned.
  useEffect(() => {
    const onResize = (): void => {
      const stage = stageRef.current;
      if (stage) {
        stage.scrollTo({
          left: targetRef.current * stage.clientWidth,
          behavior: "auto",
        });
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      closeRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const step = (delta: number): void => goTo(targetRef.current + delta);

  const onFrameKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(LAST);
    }
  };

  const onDialogKey = (event: KeyboardEvent<HTMLDialogElement>): void => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(LAST);
    }
  };

  const activeShot = SHOTS[active] ?? SHOTS[0];
  if (!activeShot) return null;
  const activeCaption = captionOf(activeShot);
  const activeLoaded = Boolean(loaded[activeShot.id]);

  return (
    <section
      id="screenshots"
      data-testid={ROOT}
      {...stylex.props(styles.section)}
    >
      <Container>
        <SectionHeading
          title={t("Screenshots")}
          lead={t(
            "Real screenshots from the game with the translation installed: Russian and Chinese interface, cards and the language menu. No mockups.",
          )}
        />
        <div
          role="group"
          aria-label={t("Screenshots")}
          data-testid={`${ROOT}--gallery`}
          onKeyDown={onFrameKey}
          {...stylex.props(styles.gallery)}
        >
          <div {...stylex.props(styles.frame)} data-testid={`${ROOT}--frame`}>
            <div
              ref={stageRef}
              data-testid={`${ROOT}--stage`}
              {...stylex.props(styles.stage)}
            >
              <ul {...stylex.props(styles.track)}>
                {SHOTS.map((shot, index) => {
                  const caption = captionOf(shot);
                  const isLoaded = Boolean(loaded[shot.id]);
                  return (
                    <li
                      key={shot.id}
                      aria-label={`${index + 1} / ${SHOTS.length}`}
                      data-testid={`${ROOT}--shot-${shot.id}`}
                      {...stylex.props(styles.slide)}
                    >
                      <button
                        type="button"
                        tabIndex={index === active ? 0 : -1}
                        aria-label={caption}
                        aria-busy={!isLoaded}
                        onClick={(event) => openAt(index, event.currentTarget)}
                        data-testid={`${ROOT}--open-${shot.id}`}
                        data-loaded={isLoaded}
                        {...stylex.props(
                          styles.shotBtn,
                          !isLoaded && styles.mediaPending,
                        )}
                      >
                        <img
                          ref={(img) => markIfComplete(shot.id, img)}
                          src={joinBaseUrl(import.meta.env.BASE_URL, shot.file)}
                          width={shot.width}
                          height={shot.height}
                          decoding="async"
                          alt={caption}
                          onLoad={() => markLoaded(shot.id)}
                          onError={() => markLoaded(shot.id)}
                          {...stylex.props(
                            styles.img,
                            !isLoaded && styles.imgPending,
                          )}
                        />
                      </button>
                      <p aria-hidden="true" {...stylex.props(styles.caption)}>
                        {caption}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={active === 0}
              aria-label={t("Previous screenshot")}
              data-testid={`${ROOT}--prev`}
              {...stylex.props(
                styles.arrow,
                styles.arrowLeft,
                focusRing.ring,
                reducedMotion.safe,
              )}
            >
              <Icon name="chevron-left" size={26} />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              disabled={active === LAST}
              aria-label={t("Next screenshot")}
              data-testid={`${ROOT}--next`}
              {...stylex.props(
                styles.arrow,
                styles.arrowRight,
                focusRing.ring,
                reducedMotion.safe,
              )}
            >
              <Icon name="chevron-right" size={26} />
            </button>
          </div>

          <div {...stylex.props(styles.bar)}>
            <output
              aria-live="polite"
              aria-atomic="true"
              data-testid={`${ROOT}--counter`}
              {...stylex.props(styles.counter)}
            >
              {active + 1} / {SHOTS.length}
            </output>
            <span {...stylex.props(styles.hint)}>
              {t("Choose a screenshot")}
            </span>
          </div>

          <ul
            aria-label={t("Choose a screenshot")}
            data-testid={`${ROOT}--thumbs`}
            {...stylex.props(styles.thumbs)}
          >
            {SHOTS.map((shot, index) => {
              const caption = captionOf(shot);
              const isLoaded = Boolean(loaded[shot.id]);
              return (
                <li key={shot.id} {...stylex.props(styles.thumbItem)}>
                  <button
                    type="button"
                    tabIndex={index === active ? 0 : -1}
                    aria-current={index === active ? "true" : undefined}
                    aria-label={caption}
                    aria-busy={!isLoaded}
                    onClick={() => goTo(index)}
                    data-testid={`${ROOT}--thumb-${shot.id}`}
                    data-loaded={isLoaded}
                    {...stylex.props(
                      styles.thumbBtn,
                      !isLoaded && styles.mediaPending,
                      index === active && styles.thumbActive,
                      focusRing.ring,
                      reducedMotion.safe,
                    )}
                  >
                    <img
                      ref={(img) => markIfComplete(shot.id, img)}
                      src={joinBaseUrl(import.meta.env.BASE_URL, shot.file)}
                      width={shot.width}
                      height={shot.height}
                      decoding="async"
                      alt=""
                      onLoad={() => markLoaded(shot.id)}
                      onError={() => markLoaded(shot.id)}
                      {...stylex.props(
                        styles.thumbImg,
                        !isLoaded && styles.imgPending,
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </Container>

      <dialog
        ref={dialogRef}
        aria-label={t("Screenshots")}
        data-testid={`${ROOT}--dialog`}
        onClose={() => {
          setOpen(false);
          openerRef.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
        onKeyDown={onDialogKey}
        {...stylex.props(styles.dialog)}
      >
        <div {...stylex.props(styles.lightbox)}>
          <img
            src={joinBaseUrl(import.meta.env.BASE_URL, activeShot.file)}
            width={activeShot.width}
            height={activeShot.height}
            decoding="async"
            alt={activeCaption}
            data-loaded={activeLoaded}
            data-testid={`${ROOT}--lightbox-image`}
            onLoad={() => markLoaded(activeShot.id)}
            onError={() => markLoaded(activeShot.id)}
            {...stylex.props(
              styles.lbImg,
              !activeLoaded && styles.mediaPending,
              !activeLoaded && styles.imgPending,
            )}
          />
          <button
            ref={closeRef}
            type="button"
            aria-label={t("Close")}
            data-testid={`${ROOT}--lightbox-close`}
            onClick={() => dialogRef.current?.close()}
            {...stylex.props(styles.lbClose, focusRing.ring)}
          >
            <Icon name="close" size={20} />
          </button>
          <button
            type="button"
            aria-label={t("Previous screenshot")}
            data-testid={`${ROOT}--lightbox-prev`}
            disabled={active === 0}
            onClick={() => step(-1)}
            {...stylex.props(styles.lbArrow, styles.lbPrev, focusRing.ring)}
          >
            <Icon name="chevron-left" size={24} />
          </button>
          <button
            type="button"
            aria-label={t("Next screenshot")}
            data-testid={`${ROOT}--lightbox-next`}
            disabled={active === LAST}
            onClick={() => step(1)}
            {...stylex.props(styles.lbArrow, styles.lbNext, focusRing.ring)}
          >
            <Icon name="chevron-right" size={24} />
          </button>
        </div>
        <div {...stylex.props(styles.lbMeta)}>
          <span {...stylex.props(styles.lbCounter)}>
            {active + 1} / {SHOTS.length}
          </span>
          <span {...stylex.props(styles.lbCaption)}>{activeCaption}</span>
        </div>
      </dialog>
    </section>
  );
}
