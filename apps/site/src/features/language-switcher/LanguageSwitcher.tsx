import { useEffect, useId, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { UI_LOCALES } from "@munchkin-multilang/ui/locales";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Flag } from "../../shared/ui/Flag";
import { Icon } from "../../shared/ui/icons";
import { styles as s } from "./LanguageSwitcher.styles";

export const ROOT = "LanguageSwitcher";

export function LanguageSwitcher() {
  const { t, locale, setLocale } = useSiteI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const current =
    UI_LOCALES.find((entry) => entry.code === locale) ?? UI_LOCALES[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} data-testid={ROOT} {...stylex.props(s.root)}>
      <button
        type="button"
        data-testid={`${ROOT}--trigger`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("Choose language")}
        onClick={() => setOpen((value) => !value)}
        {...stylex.props(s.trigger, focusRing.ring, reducedMotion.safe)}
      >
        {current ? <Flag code={current.code} size={22} /> : null}
        <span {...stylex.props(s.currentName)}>{current?.nativeLabel}</span>
        <span
          {...stylex.props(s.chevron, open && s.chevronOpen)}
          aria-hidden="true"
        >
          <Icon name="chevron-down" size={16} />
        </span>
      </button>

      {open ? (
        <ul
          id={menuId}
          role="listbox"
          aria-label={t("Choose language")}
          data-testid={`${ROOT}--menu`}
          {...stylex.props(s.menu, reducedMotion.safe)}
        >
          {UI_LOCALES.map((entry) => {
            const selected = entry.code === locale;
            return (
              <li key={entry.code} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  lang={entry.code}
                  dir={entry.code === "he" ? "rtl" : "ltr"}
                  data-testid={`${ROOT}--option-${entry.code}`}
                  onClick={() => {
                    void setLocale(entry.code);
                    setOpen(false);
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
