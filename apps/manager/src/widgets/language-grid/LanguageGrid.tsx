import * as stylex from "@stylexjs/stylex";
import { flagAssetUrl } from "@munchkin-multilang/ui/assets";
import type { LocaleCode } from "@munchkin-multilang/ui/locales";
import type { ManifestLanguage } from "../../shared/api/types";
import { languageDisplay } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import { formatInteger, formatPercent } from "../../shared/lib/format";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./LanguageGrid.styles";

export const ROOT = "LanguageGrid";

export interface LanguageGridProps {
  readonly languages: readonly ManifestLanguage[];
  readonly selected: string | null;
  readonly installedLanguages: readonly string[];
  readonly disabled: boolean;
  readonly onSelect: (code: string) => void;
}

export function LanguageGrid({
  languages,
  selected,
  installedLanguages,
  disabled,
  onSelect,
}: LanguageGridProps) {
  const { t } = useI18n();

  return (
    <section {...rootTestId(ROOT)} {...stylex.props(styles.card)}>
      <h2 {...stylex.props(styles.heading)}>
        {t("Choose translation language")}
      </h2>
      <p {...stylex.props(styles.hint)} data-testid={testId(ROOT, "hint")}>
        {t("Only languages included in this release can be installed.")}
      </p>
      {languages.length === 0 ? (
        <p {...stylex.props(styles.empty)} data-testid={testId(ROOT, "empty")}>
          {t("Only languages included in this release can be installed.")}
        </p>
      ) : (
        <div
          {...stylex.props(styles.grid)}
          role="radiogroup"
          aria-label={t("Choose translation language")}
        >
          {languages.map((entry) => {
            const display = languageDisplay(entry.code);
            const isSelected = entry.code === selected;
            const isInstalled = installedLanguages.includes(entry.code);
            const fraction =
              entry.lines > 0 ? entry.translated / entry.lines : 0;
            return (
              <button
                key={entry.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                {...stylex.props(
                  styles.option,
                  isSelected && styles.optionSelected,
                  focusable,
                  motionSafe,
                )}
                data-testid={testId(ROOT, `option-${entry.code}`)}
                data-language={entry.code}
                disabled={disabled}
                onClick={() => onSelect(entry.code)}
              >
                <span {...stylex.props(styles.optionTop)}>
                  <img
                    src={flagAssetUrl(entry.code as LocaleCode)}
                    alt=""
                    width={24}
                    height={24}
                    {...stylex.props(styles.flag)}
                  />
                  <span {...stylex.props(styles.native)}>
                    {display.nativeLabel}
                  </span>
                  {isInstalled ? (
                    <span {...stylex.props(styles.badgeWrap)}>
                      <span
                        {...stylex.props(styles.badge, styles.badgeInstalled)}
                      >
                        {t("Installed")}
                      </span>
                    </span>
                  ) : null}
                </span>
                <span {...stylex.props(styles.meta)}>
                  {t("Lines: {translated} of {lines}", {
                    translated: formatInteger(entry.translated),
                    lines: formatInteger(entry.lines),
                  })}
                </span>
                <span {...stylex.props(styles.meta)}>
                  {formatPercent(fraction)} ·{" "}
                  <span {...stylex.props(styles.code)}>{entry.code}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
