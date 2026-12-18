import { useId } from "react";
import * as stylex from "@stylexjs/stylex";
import { flagAssetUrl } from "@munchkin-multilang/ui/assets";
import type { LocaleCode } from "@munchkin-multilang/ui/locales";
import type { ManifestLanguage } from "../../shared/api/types";
import { languageDisplay } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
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
 * Minimal translation-language picker: one native select with a flag. Details
 * and coverage live on the landing page, not in the manager.
 */
export function LanguageGrid({
  languages,
  selected,
  disabled,
  onSelect,
}: LanguageGridProps) {
  const { t } = useI18n();
  const selectId = useId();

  return (
    <section {...rootTestId(ROOT)} {...stylex.props(styles.card)}>
      <h2 {...stylex.props(styles.heading)}>
        {t("Choose translation language")}
      </h2>
      {languages.length === 0 ? (
        <p {...stylex.props(styles.empty)} data-testid={testId(ROOT, "empty")}>
          {t("Only languages included in this release can be installed.")}
        </p>
      ) : (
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
      )}
    </section>
  );
}
