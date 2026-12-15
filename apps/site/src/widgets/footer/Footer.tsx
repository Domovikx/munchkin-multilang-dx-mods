import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { SITE_DATA } from "../../shared/config/site";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { styles } from "./Footer.styles";

export const ROOT = "Footer";

export function Footer() {
  const { t } = useSiteI18n();
  const links = SITE_DATA.links;

  return (
    <footer data-testid={ROOT} {...stylex.props(styles.footer)}>
      <Container>
        <div {...stylex.props(styles.grid)}>
          <div {...stylex.props(styles.brandCol)}>
            <a
              href="#top"
              data-testid={`${ROOT}--brand`}
              {...stylex.props(styles.brandRow, focusRing.ring)}
            >
              <span aria-hidden="true" {...stylex.props(styles.brandMark)}>
                M
              </span>
              <span {...stylex.props(styles.brandName)}>
                Munchkin Multilang
              </span>
            </a>
            <p {...stylex.props(styles.disclaimer)}>
              {t(
                "Unofficial fan project. Not affiliated with Dire Wolf Digital or Steve Jackson Games.",
              )}
            </p>
            <p {...stylex.props(styles.disclaimer)}>
              {t(
                "Munchkin is a trademark of Steve Jackson Games. Game assets remain the property of their owners.",
              )}
            </p>
          </div>

          <nav
            aria-labelledby={`${ROOT}-project`}
            {...stylex.props(styles.col)}
          >
            <h3 id={`${ROOT}-project`} {...stylex.props(styles.colTitle)}>
              {t("Project")}
            </h3>
            <ul {...stylex.props(styles.list)}>
              <li>
                <a
                  href={links.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--github`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  GitHub
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.releases}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--releases`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t("All releases")}
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.issues}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--issues`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t("Issues")}
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.steam}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--steam`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t("Steam page")}
                  <Icon name="external" size={15} />
                </a>
              </li>
              {links.steamGuide ? (
                <li>
                  <a
                    href={links.steamGuide}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`${ROOT}--steam-guide`}
                    {...stylex.props(
                      styles.link,
                      focusRing.ring,
                      reducedMotion.safe,
                    )}
                  >
                    {t("Steam guide")}
                    <Icon name="external" size={15} />
                  </a>
                </li>
              ) : null}
            </ul>
          </nav>

          <div {...stylex.props(styles.col)}>
            <h3 {...stylex.props(styles.colTitle)}>
              {t("Support (optional)")}
            </h3>
            <p {...stylex.props(styles.supportText)}>
              {t(
                "All files stay free. Donations unlock nothing and buy no priority.",
              )}
            </p>
            <ul {...stylex.props(styles.list)}>
              <li>
                <a
                  href={links.boosty}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--boosty`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  <Icon name="heart" size={16} />
                  Boosty
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.kofi}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--kofi`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  <Icon name="heart" size={16} />
                  Ko-fi
                  <Icon name="external" size={15} />
                </a>
              </li>
            </ul>
          </div>

          <div {...stylex.props(styles.col)}>
            <h3 {...stylex.props(styles.colTitle)}>{t("Licenses")}</h3>
            <ul {...stylex.props(styles.list)}>
              <li>
                <a
                  href={links.notice}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--notice`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t("Licenses and notices")}
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.license}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--license`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  MIT
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.licenseContent}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--license-content`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  CC BY-NC 4.0
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={links.thirdParty}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid={`${ROOT}--third-party`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  OFL 1.1
                  <Icon name="external" size={15} />
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${SITE_DATA.contactEmail}`}
                  data-testid={`${ROOT}--takedown`}
                  {...stylex.props(
                    styles.link,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t("Takedown contact")}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div {...stylex.props(styles.bottom)}>
          <div>
            <p {...stylex.props(styles.bottomText)}>
              {t("Code MIT · Translation CC BY-NC 4.0 · Fonts OFL")}
            </p>
            <p {...stylex.props(styles.bottomText, styles.legalLine)}>
              {t(
                "Built with TypeScript, React and Vite. No trackers, no external CDNs.",
              )}
            </p>
          </div>
          <a
            href="#top"
            data-testid={`${ROOT}--top`}
            {...stylex.props(styles.link, focusRing.ring, reducedMotion.safe)}
          >
            <Icon name="arrow-up" size={16} />
            {t("Back to top")}
          </a>
        </div>
      </Container>
    </footer>
  );
}
