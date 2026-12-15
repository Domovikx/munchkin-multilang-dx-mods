import * as stylex from "@stylexjs/stylex";
import { SITE_DATA } from "../../shared/config/site";
import type { SiteStage } from "../../shared/config/site.types";
import { useSiteI18n, type SiteCatalogKey } from "../../shared/i18n/i18n";
import { formatPercent } from "../../shared/lib/format";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { Flag } from "../../shared/ui/Flag";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Languages.styles";

export const ROOT = "Languages";

const STAGE_LABEL: Readonly<Record<SiteStage, SiteCatalogKey>> = {
  base: "Base game",
  official: "Official",
  released: "Released",
  "in-progress": "In progress",
  planned: "Planned",
  candidate: "Candidate",
};

export function Languages() {
  const { t, locale } = useSiteI18n();
  return (
    <section
      id="languages"
      data-testid={ROOT}
      {...stylex.props(styles.section)}
    >
      <Container>
        <SectionHeading
          title={t("Languages")}
          lead={t(
            "The list follows the shared language registry and the Steam demand order.",
          )}
        />
        <div data-testid={`${ROOT}--grid`} {...stylex.props(styles.grid)}>
          {SITE_DATA.languages.map((language) => {
            const percent = formatPercent(locale, language.coverage);
            const coverageLabel = t("Text coverage: {percent}", {
              percent,
            });
            const supportKey: SiteCatalogKey = language.gameTable
              ? language.localeAsset
                ? "Game locale"
                : "Extra locale"
              : "No game table";
            return (
              <article
                key={language.code}
                data-testid={`${ROOT}--card-${language.code}`}
                data-coverage={language.coverage.toFixed(4)}
                {...stylex.props(styles.card)}
              >
                <div {...stylex.props(styles.head)}>
                  <Flag code={language.code} size={30} />
                  <div {...stylex.props(styles.names)}>
                    <h3
                      lang={language.code}
                      dir={language.code === "he" ? "rtl" : "ltr"}
                      {...stylex.props(styles.nativeName)}
                    >
                      {language.nativeLabel}
                    </h3>
                  </div>
                </div>

                <div {...stylex.props(styles.coverageRow)}>
                  <span>{coverageLabel}</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={coverageLabel}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Number((language.coverage * 100).toFixed(1))}
                  {...stylex.props(styles.bar)}
                >
                  <div
                    {...stylex.props(styles.barFill)}
                    style={{
                      width: `${Math.max(language.coverage * 100, 1)}%`,
                    }}
                  />
                </div>

                <div {...stylex.props(styles.chips)}>
                  <Badge tone={language.stage === "base" ? "teal" : "neutral"}>
                    {t(STAGE_LABEL[language.stage])}
                  </Badge>
                  <Badge tone={language.gameTable ? "neutral" : "accent"}>
                    {t(supportKey)}
                  </Badge>
                </div>
              </article>
            );
          })}
        </div>
        <p {...stylex.props(styles.note)}>
          {t("Coverage comes from the PO files on every build.")}
        </p>
      </Container>
    </section>
  );
}
