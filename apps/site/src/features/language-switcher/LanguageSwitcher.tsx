import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { UI_LOCALES, textDirection } from "@munchkin-multilang/ui/locales";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Flag } from "../../shared/ui/Flag";
import { Icon } from "../../shared/ui/icons";
import { styles as s } from "./LanguageSwitcher.styles";

export const ROOT = "LanguageSwitcher";

/** Wrap-around listbox navigation for arrows plus Home/End. */
function nextMenuIndex(from: number, key: string, count: number): number {
  if (key === "ArrowDown") return (from + 1) % count;
  if (key === "ArrowUp") return (from - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return from;
}

export function LanguageSwitcher() {
  const { t, locale, setLocale } = useSiteI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const anchorRef = useRef<{ element: Element; top: number } | null>(null);
  const menuId = useId();
  const currentIndex = Math.max(
    0,
    UI_LOCALES.findIndex((entry) => entry.code === locale),
  );
  const current = UI_LOCALES[currentIndex] ?? UI_LOCALES[0];
  const [activeIndex, setActiveIndex] = useState(currentIndex);

  // Switching the UI language can reflow sections above the viewport (e.g.
  // the FAQ is pinned under the header). Keep the section nearest the header
  // anchored so the reader does not lose their place.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!anchor || !anchor.element.isConnected) return;
    const delta = anchor.element.getBoundingClientRect().top - anchor.top;
    if (Math.abs(delta) > 0.5) {
      window.scrollTo({
        top: window.scrollY + delta,
        behavior: "instant",
      });
    }
  }, [locale]);

  const captureAnchor = (): void => {
    const headerBottom =
      document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    let best: Element | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const section of document.querySelectorAll("#main > section")) {
      const rect = section.getBoundingClientRect();
      if (rect.bottom <= headerBottom) continue;
      const distance = Math.abs(rect.top - headerBottom);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = section;
      }
    }
    if (best)
      anchorRef.current = {
        element: best,
        top: best.getBoundingClientRect().top,
      };
  };

  // Move focus to the active option and keep it inside the scrolled list
  // without scrolling the page (the menu lives inside a sticky header).
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const option = optionRefs.current[activeIndex];
    option?.focus({ preventScroll: true });
    if (!menu || !option) return;
    const menuRect = menu.getBoundingClientRect();
    const optionRect = option.getBoundingClientRect();
    if (optionRect.top < menuRect.top) {
      menu.scrollTop -= menuRect.top - optionRect.top;
    } else if (optionRect.bottom > menuRect.bottom) {
      menu.scrollTop += optionRect.bottom - menuRect.bottom;
    }
  }, [open, activeIndex]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const close = (focusTrigger: boolean) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus({ preventScroll: true });
  };

  const openAt = (index: number) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const count = UI_LOCALES.length;
    if (open) setActiveIndex((index) => nextMenuIndex(index, event.key, count));
    else openAt(event.key === "ArrowDown" ? currentIndex : count - 1);
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    const count = UI_LOCALES.length;
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      event.preventDefault();
      setActiveIndex((index) => nextMenuIndex(index, event.key, count));
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      data-testid={ROOT}
      onKeyDown={onMenuKeyDown}
      {...stylex.props(s.root)}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid={`${ROOT}--trigger`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t("Choose language")}: ${current?.nativeLabel ?? ""}`}
        onClick={() => {
          if (open) close(true);
          else openAt(currentIndex);
        }}
        onKeyDown={onTriggerKeyDown}
        {...stylex.props(s.trigger, focusRing.ring, reducedMotion.safe)}
      >
        {current ? <Flag code={current.code} size={22} /> : null}
        <span
          lang={current?.code}
          dir={current ? textDirection(current.code) : undefined}
          {...stylex.props(s.currentName)}
        >
          {current?.nativeLabel}
        </span>
        <span
          {...stylex.props(s.chevron, open && s.chevronOpen)}
          aria-hidden="true"
        >
          <Icon name="chevron-down" size={16} />
        </span>
      </button>

      {open ? (
        <ul
          ref={menuRef}
          id={menuId}
          role="listbox"
          aria-label={t("Choose language")}
          data-testid={`${ROOT}--menu`}
          {...stylex.props(s.menu, reducedMotion.safe)}
        >
          {UI_LOCALES.map((entry, index) => {
            const selected = entry.code === locale;
            return (
              <li key={entry.code} role="presentation">
                <button
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={index === activeIndex ? 0 : -1}
                  lang={entry.code}
                  dir={textDirection(entry.code)}
                  data-locale={entry.code}
                  data-testid={`${ROOT}--option-${entry.code}`}
                  onClick={() => {
                    captureAnchor();
                    void setLocale(entry.code);
                    close(true);
                  }}
                  {...stylex.props(
                    s.option,
                    selected && s.optionSelected,
                    focusRing.ring,
                  )}
                >
                  <Flag code={entry.code} size={22} />
                  <span>{entry.nativeLabel}</span>
                  {selected ? (
                    <span {...stylex.props(s.check)}>
                      <Icon name="check" size={16} />
                    </span>
                  ) : (
                    <span {...stylex.props(s.optionCode)}>{entry.code}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
