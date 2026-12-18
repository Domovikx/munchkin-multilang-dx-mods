import * as stylex from "@stylexjs/stylex";
import { LanguageSwitcher } from "../../features/language-switcher";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { styles } from "./Header.styles";

export const ROOT = "Header";

const NAV_ITEMS = [
  { href: "#screenshots", key: "Screenshots" },
  { href: "#languages", key: "Languages" },
  { href: "#how-it-works", key: "How it works" },
  { href: "#download", key: "Download" },
  { href: "#faq", key: "FAQ" },
] as const;

export function Header() {
  const { t } = useSiteI18n();
  return (
    <>
      <a
        href="#main"
        data-testid={`${ROOT}--skip`}
        {...stylex.props(styles.skipLink, focusRing.ring)}
      >
        {t("Skip to content")}
      </a>
      <header data-testid={ROOT} {...stylex.props(styles.header)}>
        <Container>
          <div {...stylex.props(styles.inner)}>
            <a
              href="#top"
              aria-label="Munchkin Multilang"
              data-testid={`${ROOT}--brand`}
              {...stylex.props(
                styles.brand,
                focusRing.ring,
                reducedMotion.safe,
              )}
            >
              <span aria-hidden="true" {...stylex.props(styles.brandMark)}>
                M
              </span>
              <span {...stylex.props(styles.brandName)}>
                Munchkin Multilang
              </span>
            </a>
            <nav
              aria-label={t("Overview")}
              data-testid={`${ROOT}--nav`}
              {...stylex.props(styles.nav)}
            >
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  data-testid={`${ROOT}--link-${item.href.slice(1)}`}
                  {...stylex.props(
                    styles.navLink,
                    focusRing.ring,
                    reducedMotion.safe,
                  )}
                >
                  {t(item.key)}
                </a>
              ))}
            </nav>
            <div {...stylex.props(styles.actions)}>
              <LanguageSwitcher />
            </div>
          </div>
        </Container>
      </header>
    </>
  );
}
