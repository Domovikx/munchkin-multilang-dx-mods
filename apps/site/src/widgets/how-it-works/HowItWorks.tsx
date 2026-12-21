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
    body: "Run the manager and install the translation — all 22 languages are installed at once.",
  },
  {
    icon: "gamepad",
    title: "Play",
    body: "Launch Munchkin Digital from Steam: the installed languages appear in the game settings. The first launch with the mod may take a minute or two longer.",
  },
  {
    icon: "refresh",
    title: "Update",
    body: "When a new version is out, update the translation in the manager — no need to reinstall the game or start from scratch.",
  },
];

const ADVANTAGES: readonly Advantage[] = [
  {
    icon: "shield",
    title: "Game files stay untouched",
    body: "Nothing in the game's data folder is patched, repacked or replaced. The mod only adds its own files next to the game.",
  },
  {
    icon: "refresh",
    title: "Survives game updates",
    body: "The translation usually keeps working after game updates. If an update breaks it, install a fresh mod release from the manager — your language choice is kept.",
  },
  {
    icon: "type",
    title: "Open-license fonts",
    body: "Cyrillic, Latin, Chinese, Japanese, Korean and Hebrew text displays correctly thanks to our own open-license fonts. No game fonts are redistributed.",
  },
  {
    icon: "database",
    title: "Open translation",
    body: "Every line of every translation is stored as plain text on GitHub, so anyone can check it or suggest a fix.",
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
            "The mod runs alongside the game and loads the translation from its own files. No game files are changed or replaced.",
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
