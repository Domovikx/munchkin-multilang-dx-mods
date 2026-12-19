import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { joinBaseUrl } from "@munchkin-multilang/ui/assets";
import { SITE_DATA } from "../../shared/config/site";
import { SCREENSHOT_ALT_KEYS } from "../../shared/config/screenshot-alts";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { managerDeepLink } from "../../shared/lib/manager-link";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { LinkButton } from "../../shared/ui/LinkButton";
import { styles } from "./Hero.styles";

export const ROOT = "Hero";

export function Hero() {
  const { t, locale } = useSiteI18n();
  const [heroLoaded, setHeroLoaded] = useState(false);
  const installFallback = useRef<number | null>(null);
  const release = SITE_DATA.release;
  const inGameCount = SITE_DATA.languages.length;
  const translationCount = SITE_DATA.languages.filter(
    (language) => language.code !== "en",
  ).length;
  const heroShot = SITE_DATA.screenshots[0];
  const heroAltKey = heroShot
    ? (SCREENSHOT_ALT_KEYS[heroShot.id] ?? "Main menu in Russian")
    : "Main menu in Russian";

  const clearInstallFallback = () => {
    if (installFallback.current !== null) {
      window.clearTimeout(installFallback.current);
      installFallback.current = null;
    }
  };

  useEffect(() => clearInstallFallback, []);

  /**
   * Deep link opens the manager and starts installation when it is already
   * installed. When no handler takes focus (first visit), fall back to the
   * portable manager download so one button still works for everyone.
   */
  const handleInstallClick = () => {
    if (!release) return;
    clearInstallFallback();
    const cancel = () => clearInstallFallback();
    const onVisibility = () => {
      if (document.hidden) clearInstallFallback();
    };
    window.addEventListener("blur", cancel, { once: true });
    document.addEventListener("visibilitychange", onVisibility, {
      once: true,
    });
    installFallback.current = window.setTimeout(() => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", onVisibility);
      installFallback.current = null;
      if (document.hidden) return;
      const link = document.createElement("a");
      link.href = release.manager.url;
      link.download = release.manager.asset;
      link.rel = "noopener";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
    }, 1600);
  };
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
                "Free, unofficial fan translation for Munchkin Digital: 22 complete translations for menus, cards, rules, jokes and DLC. No game files are changed.",
              )}
            </p>
            <div {...stylex.props(styles.badges)}>
              <Badge tone="success">{t("Free")}</Badge>
              <Badge tone="accent">{t("Unofficial fan work")}</Badge>
              <Badge tone="teal">{t("No game files changed")}</Badge>
            </div>
            <div {...stylex.props(styles.actionsWrap)}>
              {release ? (
                <div {...stylex.props(styles.actions)}>
                  <LinkButton
                    href={managerDeepLink("install", locale)}
                    onClick={handleInstallClick}
                    icon="download"
                    data-testid={`${ROOT}--manager-install`}
                  >
                    {t("Install translation")}
                  </LinkButton>
                  <LinkButton
                    href="#download"
                    variant="secondary"
                    icon="download"
                    data-testid={`${ROOT}--manual-install`}
                  >
                    {t("Manual install")}
                  </LinkButton>
                </div>
              ) : (
                <div {...stylex.props(styles.actions)}>
                  <LinkButton
                    href="#download"
                    icon="download"
                    data-testid={`${ROOT}--download`}
                  >
                    {t("Manual install")}
                  </LinkButton>
                </div>
              )}
            </div>
          </div>

          {heroShot ? (
            <figure
              data-testid={`${ROOT}--media`}
              data-loaded={heroLoaded}
              aria-busy={!heroLoaded}
              {...stylex.props(
                styles.media,
                !heroLoaded && styles.mediaPending,
              )}
            >
              <img
                {...stylex.props(
                  styles.mediaImg,
                  !heroLoaded && styles.mediaImgPending,
                )}
                src={joinBaseUrl(import.meta.env.BASE_URL, heroShot.file)}
                width={heroShot.width}
                height={heroShot.height}
                alt={t(heroAltKey)}
                decoding="async"
                fetchPriority="high"
                onLoad={() => setHeroLoaded(true)}
                onError={() => setHeroLoaded(true)}
              />
            </figure>
          ) : null}
        </div>

        <div {...stylex.props(styles.stats)}>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              {inGameCount}
            </span>
            <span {...stylex.props(styles.statLabel)}>
              {t("Languages in game")}
            </span>
          </div>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              {translationCount}
            </span>
            <span {...stylex.props(styles.statLabel)}>
              {t("Complete translations")}
            </span>
          </div>
          <div {...stylex.props(styles.stat)}>
            <span dir="ltr" {...stylex.props(styles.statValue)}>
              1
            </span>
            <span {...stylex.props(styles.statLabel)}>
              {t("One-click install")}
            </span>
          </div>
        </div>
      </Container>
    </section>
  );
}
