import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { flagAssetUrl } from "@munchkin-multilang/ui/flags";
import { UI_LOCALES } from "@munchkin-multilang/ui/locales";
import { nextMenuIndex } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import { IconCheck, IconChevronDown } from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./LanguageSwitcher.styles";

export const ROOT = "LanguageSwitcher";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const currentIndex = Math.max(
    0,
    UI_LOCALES.findIndex((entry) => entry.code === locale),
  );
  const current = UI_LOCALES[currentIndex] ?? UI_LOCALES[0]!;

  useEffect(() => {
    if (!open) return;
    setActiveIndex(currentIndex);
    // Move focus into the opened list.
    optionRefs.current[currentIndex]?.focus();
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, currentIndex]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const close = (focusTrigger: boolean) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const select = (index: number) => {
    const entry = UI_LOCALES[index];
    if (!entry) return;
    setLocale(entry.code);
    close(true);
  };

  const openWith = (delta: "current" | "first" | "last") => {
    const count = UI_LOCALES.length;
    let index = currentIndex;
    if (delta === "first") index = 0;
    if (delta === "last") index = count - 1;
    setActiveIndex(index);
    setOpen(true);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (
      event.key === "ArrowDown" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      if (open) {
        setActiveIndex((index) =>
          nextMenuIndex(index, "ArrowDown", UI_LOCALES.length),
        );
      } else {
        openWith("current");
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (open) {
        setActiveIndex((index) =>
          nextMenuIndex(index, "ArrowUp", UI_LOCALES.length),
        );
      } else {
        openWith("last");
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close(true);
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const count = UI_LOCALES.length;
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      event.preventDefault();
      const next = nextMenuIndex(activeIndex, event.key, count);
      if (next >= 0) setActiveIndex(next);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  return (
    <div
      ref={rootRef}
      {...rootTestId(ROOT)}
      {...stylex.props(styles.root)}
      onKeyDown={onMenuKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        {...stylex.props(styles.trigger, focusable, motionSafe)}
        data-testid={testId(ROOT, "trigger")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("Language")}: ${current.nativeLabel}`}
        onClick={() => (open ? close(false) : openWith("current"))}
        onKeyDown={onTriggerKeyDown}
      >
        <img
          src={flagAssetUrl(current.code)}
          alt=""
          width={24}
          height={24}
          {...stylex.props(styles.flag)}
        />
        <span {...stylex.props(styles.labelWrap)}>
          <span {...stylex.props(styles.caption)}>{t("Language")}</span>
          <span {...stylex.props(styles.label)}>{current.nativeLabel}</span>
        </span>
        <span
          {...stylex.props(
            styles.chevron,
            open && styles.chevronOpen,
            motionSafe,
          )}
        >
          <IconChevronDown size={18} />
        </span>
      </button>
      {open ? (
        <div
          {...stylex.props(styles.menu, motionSafe)}
          role="listbox"
          aria-label={t("Choose language")}
          data-testid={testId(ROOT, "menu")}
        >
          {UI_LOCALES.map((entry, index) => {
            const selected = entry.code === locale;
            return (
              <button
                key={entry.code}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                tabIndex={index === activeIndex ? 0 : -1}
                {...stylex.props(
                  styles.option,
                  index === activeIndex && styles.optionActive,
                  selected && styles.optionSelected,
                  focusable,
                )}
                data-testid={testId(ROOT, `option-${entry.code}`)}
                data-locale={entry.code}
                onClick={() => select(index)}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <img
                  src={flagAssetUrl(entry.code)}
                  alt=""
                  width={24}
                  height={24}
                  {...stylex.props(styles.flag)}
                />
                <span {...stylex.props(styles.optionText)}>
                  <span {...stylex.props(styles.optionNative)}>
                    {entry.nativeLabel}
                  </span>
                  <span {...stylex.props(styles.optionSecondary)}>
                    {entry.code} · {entry.label}
                  </span>
                </span>
                {selected ? (
                  <span {...stylex.props(styles.check)}>
                    <IconCheck size={18} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
