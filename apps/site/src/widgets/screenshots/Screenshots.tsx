import * as stylex from "@stylexjs/stylex";
import { joinBaseUrl } from "@munchkin-multilang/ui/assets";
import { SITE_DATA } from "../../shared/config/site";
import { SCREENSHOT_ALT_KEYS } from "../../shared/config/screenshot-alts";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Screenshots.styles";

export const ROOT = "Screenshots";

export function Screenshots() {
  const { t } = useSiteI18n();
  return (
    <section
      id="screenshots"
      data-testid={ROOT}
      {...stylex.props(styles.section)}
    >
      <Container>
        <SectionHeading
          title={t("Screenshots")}
          lead={t(
            "Real frames from the running game: Russian UI, Chinese CJK fallback and the runtime language switch. No mockups.",
          )}
        />
        <div data-testid={`${ROOT}--gallery`} {...stylex.props(styles.gallery)}>
          {SITE_DATA.screenshots.map((shot, index) => {
            const altKey =
              SCREENSHOT_ALT_KEYS[shot.id] ?? "Main menu in Russian";
            const alt = t(altKey);
            return (
              <figure
                key={shot.id}
                data-testid={`${ROOT}--shot-${shot.id}`}
                {...stylex.props(styles.figure)}
              >
                <img
                  {...stylex.props(styles.img)}
                  src={joinBaseUrl(import.meta.env.BASE_URL, shot.file)}
                  width={shot.width}
                  height={shot.height}
                  alt={alt}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                />
                <figcaption {...stylex.props(styles.caption)}>{alt}</figcaption>
              </figure>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
