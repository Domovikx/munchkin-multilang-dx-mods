import { useId } from "react";
import * as stylex from "@stylexjs/stylex";
import { flagAssetUrl } from "@munchkin-multilang/ui/assets";
import type { LocaleCode } from "@munchkin-multilang/ui/locales";
import type { ManifestLanguage } from "../../shared/api/types";
import { languageDisplay } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import { formatInteger, formatPercent } from "../../shared/lib/format";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable } from "./LanguageGrid.styles";

export const ROOT = "LanguageGrid";

export interface LanguageGridProps {
  readonly languages: readonly ManifestLanguage[];
  readonly selected: string | null;
  readonly installedLanguages: readonly string[];
  readonly disabled: boolean;
  readonly onSelect: (code: string) => void;
}

/**
 * Compact translation-language picker: one native select instead of a wall of
 * 22 cards, so the install controls stay above the fold.
 */
export function LanguageGrid({
  languages,
  selected,
  installedLanguages,
  disabled,
  onSelect,
}: LanguageGridProps) {
  const { t } = useI18n();
  const selectId = useId();
  const selectedEntry =
    languages.find((entry) => entry.code === selected) ?? null;
  const installed = selected ? installedLanguages.includes(selected) : false;
  const fraction =
    selectedEntry && selectedEntry.lines > 0
      ? selectedEntry.translated / selectedEntry.lines
      : 0;

  return (
    <section {...rootTestId(ROOT)} {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.head)}>
        <h2 {...stylex.props(styles.heading)}>
          {t("Choose translation language")}
        </h2>
        <p {...stylex.props(styles.hint)} data-testid={testId(ROOT, "hint")}>
          {t("Only languages included in this release can be installed.")}
        </p>
      </div>
      {languages.length === 0 ? (
        <p {...stylex.props(styles.empty)} data-testid={testId(ROOT, "empty")}>
          {t("Only languages included in this release can be installed.")}
        </p>
      ) : (
        <>
          <div {...stylex.props(styles.selectRow)}>
            {selected ? (
              <img
                src={flagAssetUrl(selected as LocaleCode)}
                alt=""
                width={28}
                height={28}
                {...stylex.props(styles.flag)}
              />
            ) : null}
            <select
              id={selectId}
              {...stylex.props(styles.select, focusable)}
              aria-label={t("Choose translation language")}
              data-testid={testId(ROOT, "select")}
              value={selected ?? ""}
              disabled={disabled}
              onChange={(event) => onSelect(event.target.value)}
            >
              {languages.map((entry) => {
                const display = languageDisplay(entry.code);
                return (
                  <option key={entry.code} value={entry.code}>
                    {display.nativeLabel} ({entry.code})
                  </option>
                );
              })}
            </select>
          </div>
          {selectedEntry ? (
            <p
              {...stylex.props(styles.meta)}
              data-testid={testId(ROOT, "selected")}
            >
              {t("Lines: {translated} of {lines}", {
                translated: formatInteger(selectedEntry.translated),
                lines: formatInteger(selectedEntry.lines),
              })}{" "}
              · {formatPercent(fraction)}
              {installed ? (
                <>
                  {" · "}
                  <span {...stylex.props(styles.badge)}>{t("Installed")}</span>
                </>
              ) : null}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
