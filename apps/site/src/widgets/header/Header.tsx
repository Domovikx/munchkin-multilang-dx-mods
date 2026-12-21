import { useEffect, useId, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { LanguageSwitcher } from "../../features/language-switcher";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { styles } from "./Header.styles";

export const ROOT = "Header";

const NAV_ITEMS = [
  { href: "#download", key: "Download" },
  { href: "#languages", key: "Languages" },
  { href: "#screenshots", key: "Screenshots" },
  { href: "#how-it-works", key: "How it works" },
  { href: "#faq", key: "FAQ" },
] as const;

export function Header() {
  const { t } = useSiteI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node))
        setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus({ preventScroll: true });
      }
    };
    const media = window.matchMedia("(min-width: 960px)");
    const onMediaChange = () => {
      if (media.matches) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    media.addEventListener("change", onMediaChange);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      media.removeEventListener("change", onMediaChange);
    };
  }, [menuOpen]);

  return (
    <>
      <a
        href="#main"
        data-testid={`${ROOT}--skip`}
        {...stylex.props(styles.skipLink, focusRing.ring)}
      >
        {t("Skip to content")}
      </a>
      <header
        ref={headerRef}
        data-testid={ROOT}
        {...stylex.props(styles.header)}
      >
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
              <button
                ref={toggleRef}
                type="button"
                data-testid={`${ROOT}--menu-toggle`}
                aria-haspopup="true"
                aria-expanded={menuOpen}
                aria-controls={menuOpen ? panelId : undefined}
                aria-label={t("Navigation menu")}
                onClick={() => setMenuOpen((open) => !open)}
                {...stylex.props(
                  styles.menuButton,
                  focusRing.ring,
                  reducedMotion.safe,
                )}
              >
                <Icon name={menuOpen ? "close" : "menu"} size={22} />
              </button>
            </div>
          </div>
        </Container>
        {menuOpen ? (
          <div
            id={panelId}
            data-testid={`${ROOT}--mobile-menu`}
            {...stylex.props(styles.mobilePanel)}
          >
            <Container>
              <nav
                aria-label={t("Overview")}
                data-testid={`${ROOT}--mobile-nav`}
                {...stylex.props(styles.mobileNav)}
              >
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    data-testid={`${ROOT}--mobile-link-${item.href.slice(1)}`}
                    onClick={() => setMenuOpen(false)}
                    {...stylex.props(
                      styles.mobileNavLink,
                      focusRing.ring,
                      reducedMotion.safe,
                    )}
                  >
                    {t(item.key)}
                  </a>
                ))}
              </nav>
            </Container>
          </div>
        ) : null}
      </header>
    </>
  );
}
