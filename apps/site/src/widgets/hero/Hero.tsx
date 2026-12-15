import * as stylex from "@stylexjs/stylex";
import { joinBaseUrl } from "@munchkin-multilang/ui/assets";
import { SITE_DATA } from "../../shared/config/site";
import { SCREENSHOT_ALT_KEYS } from "../../shared/config/screenshot-alts";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { LinkButton } from "../../shared/ui/LinkButton";
import { styles } from "./Hero.styles";

export const ROOT = "Hero";

export function Hero() {
  const { t } = useSiteI18n();
  const release = SITE_DATA.release;
  const languageCount = SITE_DATA.languages.length;
  const gameLocaleCount = SITE_DATA.languages.filter(
    (language) => language.stage !== "candidate",
  ).length;
  const heroShot = SITE_DATA.screenshots[0];
  const heroAltKey = heroShot
    ? (SCREENSHOT_ALT_KEYS[heroShot.id] ?? "Main menu in Russian")
    : "Main menu in Russian";

  return (
    <section id="top" data-testid={ROOT} {...stylex.props(styles.section)}>
      <Container>
        <div {...stylex.props(styles.grid)}>
          <div {...stylex.props(styles.copy)}>
            <h1 data-testid={`${ROOT}--title`} {...stylex.props(styles.title)}>
              {t("Play Munchkin in your language")}
            </h1>
            <p data-testid={`${ROOT}--lead`} {...stylex.props(styles.lead)}>
              {t(
                "A free, unofficial fan translation for Munchkin Digital. Cards, rules, jokes and DLC text — in the language you actually think in.",
              )}
            </p>
            <div {...stylex.props(styles.badges)}>
              <Badge tone="success">{t("Free")}</Badge>
              <Badge tone="accent">{t("Unofficial fan work")}</Badge>
              <Badge tone="teal">{t("No game files changed")}</Badge>
            </div>
            <div {...stylex.props(styles.actions)}>
              <LinkButton
                href={release ? release.manager.url : "#download"}
                external={Boolean(release)}
                icon="download"
                data-testid={`${ROOT}--download`}
              >
                {t("Download manager")}
              </LinkButton>
              <LinkButton
                href={SITE_DATA.links.releases}
                external
                variant="secondary"
                icon="code"
                data-testid={`${ROOT}--releases`}
              >
                {t("GitHub Releases")}
              </LinkButton>
            </div>
          </div>

          {heroShot ? (
            <figure
              data-testid={`${ROOT}--media`}
              {...stylex.props(styles.media)}
            >
              <img
                {...stylex.props(styles.mediaImg)}
                src={joinBaseUrl(import.meta.env.BASE_URL, heroShot.file)}
                width={heroShot.width}
                height={heroShot.height}
                alt={t(heroAltKey)}
                decoding="async"
                fetchPriority="high"
              />
            </figure>
          ) : null}
        </div>

        <div {...stylex.props(styles.stats)}>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              {languageCount}
            </span>
            <span {...stylex.props(styles.statLabel)}>
              {t("Interface languages")}
            </span>
          </div>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              {gameLocaleCount}
            </span>
            <span {...stylex.props(styles.statLabel)}>{t("Game locales")}</span>
          </div>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              .exe
            </span>
            <span {...stylex.props(styles.statLabel)}>
              {t("Portable manager")}
            </span>
          </div>
        </div>
      </Container>
    </section>
  );
}
