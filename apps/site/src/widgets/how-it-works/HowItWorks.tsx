import * as stylex from "@stylexjs/stylex";
import type { SiteCatalogKey } from "../../shared/i18n/i18n";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Icon, type IconName } from "../../shared/ui/icons";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./HowItWorks.styles";

export const ROOT = "HowItWorks";

interface Step {
  readonly icon: IconName;
  readonly title: SiteCatalogKey;
  readonly body: SiteCatalogKey;
}

interface Advantage {
  readonly icon: IconName;
  readonly title: SiteCatalogKey;
  readonly body: SiteCatalogKey;
}

const STEPS: readonly Step[] = [
  {
    icon: "download",
    title: "Install",
    body: "Pick a language and install the runtime with the manager.",
  },
  {
    icon: "gamepad",
    title: "Play",
    body: "Launch Munchkin Digital from Steam. The hook appears before the main menu.",
  },
  {
    icon: "refresh",
    title: "Update",
    body: "When a new release lands, update from the manager — no full reinstall.",
  },
];

const ADVANTAGES: readonly Advantage[] = [
  {
    icon: "shield",
    title: "Game files stay untouched",
    body: "Nothing is patched, repacked or replaced inside Munchkin_Data.",
  },
  {
    icon: "refresh",
    title: "Survives game updates",
    body: "A new game patch means a new mod update, not a file-replacement ritual after every patch.",
  },
  {
    icon: "type",
    title: "OFL fonts only",
    body: "Alegreya, Yeseva One, PT Sans and Noto Serif CJK cover Latin, Cyrillic, CJK and Hebrew. No game fonts are redistributed.",
  },
  {
    icon: "database",
    title: "Open, reviewable data",
    body: "Translations live in plain key=value tables built from reviewed PO files.",
  },
];

export function HowItWorks() {
  const { t } = useSiteI18n();
  return (
    <section
      id="how-it-works"
      data-testid={ROOT}
      {...stylex.props(styles.section)}
    >
      <Container>
        <SectionHeading
          title={t("How it works")}
          lead={t(
            "A runtime hook loads our tables next to the game. Munchkin_Data stays untouched, so Steam Verify Integrity does not wipe the translation.",
          )}
        />
        <ol data-testid={`${ROOT}--steps`} {...stylex.props(styles.steps)}>
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              data-testid={`${ROOT}--step-${index + 1}`}
              {...stylex.props(styles.step)}
            >
              <div {...stylex.props(styles.stepTop)}>
                <span aria-hidden="true" {...stylex.props(styles.stepIcon)}>
                  <Icon name={step.icon} size={22} />
                </span>
                <span {...stylex.props(styles.stepNumber)}>
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <h3 {...stylex.props(styles.stepTitle)}>{t(step.title)}</h3>
              <p {...stylex.props(styles.stepBody)}>{t(step.body)}</p>
            </li>
          ))}
        </ol>

        <div
          data-testid={`${ROOT}--advantages`}
          {...stylex.props(styles.advantages)}
        >
          {ADVANTAGES.map((advantage, index) => (
            <article
              key={advantage.title}
              data-testid={`${ROOT}--advantage-${index}`}
              {...stylex.props(styles.advantage)}
            >
              <span aria-hidden="true" {...stylex.props(styles.advantageIcon)}>
                <Icon name={advantage.icon} size={24} />
              </span>
              <div>
                <h3 {...stylex.props(styles.advantageTitle)}>
                  {t(advantage.title)}
                </h3>
                <p {...stylex.props(styles.advantageBody)}>
                  {t(advantage.body)}
                </p>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}
