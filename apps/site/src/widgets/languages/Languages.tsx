import * as stylex from "@stylexjs/stylex";
import { SITE_DATA } from "../../shared/config/site";
import type { SiteLanguage } from "../../shared/config/site.types";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Flag } from "../../shared/ui/Flag";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Languages.styles";

export const ROOT = "Languages";

function LanguageCard({ language }: { readonly language: SiteLanguage }) {
  return (
    <article
      data-testid={`${ROOT}--card-${language.code}`}
      data-coverage={language.coverage.toFixed(4)}
      {...stylex.props(styles.card)}
    >
      <Flag code={language.code} size={24} />
      <span
        lang={language.code}
        dir={language.code === "he" ? "rtl" : "ltr"}
        {...stylex.props(styles.nativeName)}
      >
        {language.nativeLabel}
      </span>
    </article>
  );
}

export function Languages() {
  const { t } = useSiteI18n();
  const languages = SITE_DATA.languages;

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
            "All 22 translations plus the English original are already in the game. Every translation is finished — menus, cards, rules, DLC.",
          )}
        />
        <div data-testid={`${ROOT}--grid`} {...stylex.props(styles.grid)}>
          {languages.map((language) => (
            <LanguageCard key={language.code} language={language} />
          ))}
        </div>
      </Container>
    </section>
  );
}
