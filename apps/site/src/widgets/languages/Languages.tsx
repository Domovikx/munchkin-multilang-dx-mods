import * as stylex from "@stylexjs/stylex";
import { SITE_DATA } from "../../shared/config/site";
import type { SiteLanguage } from "../../shared/config/site.types";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { formatPercent } from "../../shared/lib/format";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { Flag } from "../../shared/ui/Flag";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Languages.styles";

export const ROOT = "Languages";

function LanguageCard({
  language,
  ready,
}: {
  readonly language: SiteLanguage;
  readonly ready: boolean;
}) {
  const { t, locale } = useSiteI18n();
  const isBase = language.code === "en";
  const badgeKey = ready ? "Not in game yet" : isBase ? "Original" : "In game";
  const badgeTone = ready || isBase ? "neutral" : "teal";
  const showCoverage = language.coverage < 0.999;
  const percent = formatPercent(locale, language.coverage);

  return (
    <article
      data-testid={`${ROOT}--card-${language.code}`}
      data-coverage={language.coverage.toFixed(4)}
      {...stylex.props(styles.card, ready && styles.cardReady)}
    >
      <div {...stylex.props(styles.head)}>
        <Flag code={language.code} size={30} />
        <div {...stylex.props(styles.names)}>
          <p
            lang={language.code}
            dir={language.code === "he" ? "rtl" : "ltr"}
            {...stylex.props(styles.nativeName)}
          >
            {language.nativeLabel}
          </p>
          {!isBase ? (
            <p {...stylex.props(styles.label)}>{language.label}</p>
          ) : null}
        </div>
      </div>
      <div {...stylex.props(styles.footer)}>
        <Badge tone={badgeTone}>{t(badgeKey)}</Badge>
        {showCoverage ? (
          <span {...stylex.props(styles.coverageRow)}>
            {t("Text coverage: {percent}", { percent })}
          </span>
        ) : null}
      </div>
    </article>
  );
}

export function Languages() {
  const { t } = useSiteI18n();
  const inGame = SITE_DATA.languages.filter(
    (language) => language.stage !== "candidate",
  );
  const ready = SITE_DATA.languages.filter(
    (language) => language.stage === "candidate",
  );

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
            "15 complete translations plus the English original are already in the game. Every translation is finished — menus, cards, rules, DLC.",
          )}
        />
        <div data-testid={`${ROOT}--groups`} {...stylex.props(styles.groups)}>
          <div>
            <h3 {...stylex.props(styles.groupTitle)}>
              {t("Available in game ({count})", { count: inGame.length })}
            </h3>
            <div data-testid={`${ROOT}--grid`} {...stylex.props(styles.grid)}>
              {inGame.map((language) => (
                <LanguageCard
                  key={language.code}
                  language={language}
                  ready={false}
                />
              ))}
            </div>
          </div>
          {ready.length > 0 ? (
            <div data-testid={`${ROOT}--ready`}>
              <h3 {...stylex.props(styles.groupTitle)}>
                {t("Translation ready, not in game yet ({count})", {
                  count: ready.length,
                })}
              </h3>
              <p {...stylex.props(styles.groupLead)}>
                {t(
                  "The text is fully translated, but the game does not support these languages yet, so they cannot be selected in the game menu.",
                )}
              </p>
              <div {...stylex.props(styles.grid)}>
                {ready.map((language) => (
                  <LanguageCard key={language.code} language={language} ready />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
