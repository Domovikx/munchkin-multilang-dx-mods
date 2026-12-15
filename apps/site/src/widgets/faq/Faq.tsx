import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { SITE_DATA } from "../../shared/config/site";
import { useSiteI18n, type SiteCatalogKey } from "../../shared/i18n/i18n";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Faq.styles";

export const ROOT = "Faq";

interface FaqEntry {
  readonly question: SiteCatalogKey;
  readonly answer: SiteCatalogKey;
  readonly needsEmail?: boolean;
}

const ENTRIES: readonly FaqEntry[] = [
  {
    question: "Is this official?",
    answer:
      "No. This is an unofficial, non-commercial fan work. It is not affiliated with, endorsed by or sponsored by Dire Wolf Digital or Steve Jackson Games. Munchkin is a registered trademark of Steve Jackson Games.",
  },
  {
    question: "Do I need to own the game?",
    answer:
      "Yes. The translation only works on top of a legitimately purchased Steam copy of Munchkin Digital. No game files are included.",
  },
  {
    question: "Is it free?",
    answer:
      "Yes. All files are free, there is no paid early access, and donations unlock nothing. Support is optional.",
  },
  {
    question: "What if the rights holders ask to remove it?",
    answer:
      "We remove the project on the first request. Contact us through GitHub Issues or {email}.",
    needsEmail: true,
  },
  {
    question: "What are the requirements?",
    answer:
      "Windows 10 or 11 and the Steam version of Munchkin Digital. The manager is portable and does not need admin rights unless the game folder is protected.",
  },
  {
    question: "Where does it install?",
    answer:
      "BepInEx, dotnet and the plugin folder sit next to the game. Nothing inside Munchkin_Data is modified.",
  },
  {
    question: "What happens after a game update?",
    answer:
      "The runtime keeps working while BepInEx is compatible. If a patch breaks it, install the updated mod from a new release; your language choice is kept.",
  },
  {
    question: "Does multiplayer still work?",
    answer:
      "The mod changes displayed text only. It does not touch gameplay, matchmaking or account data. Use it at your own risk and follow the game's EULA.",
  },
  {
    question: "Which languages are included?",
    answer:
      "Every language from the shared registry appears in the interface. Coverage differs: Russian is complete, some official locales are nearly complete, and candidate languages are planned.",
  },
  {
    question: "Can I help translate?",
    answer:
      "Yes. The PO files and the toolchain are open; open an issue or a pull request with your language.",
  },
  {
    question: "Where are the source and licenses?",
    answer:
      "The code is MIT, the translation is CC BY-NC 4.0, and the fonts are OFL 1.1. Everything is linked in the footer.",
  },
];

export function Faq() {
  const { t } = useSiteI18n();
  const baseId = useId();
  const [openItems, setOpenItems] = useState<ReadonlySet<number>>(
    () => new Set([0]),
  );

  const toggle = (index: number) => {
    setOpenItems((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <section id="faq" data-testid={ROOT} {...stylex.props(styles.section)}>
      <Container>
        <SectionHeading title={t("FAQ")} />
        <div data-testid={`${ROOT}--list`} {...stylex.props(styles.list)}>
          {ENTRIES.map((entry, index) => {
            const open = openItems.has(index);
            const panelId = `${baseId}-panel-${index}`;
            return (
              <article
                key={entry.question}
                data-testid={`${ROOT}--item-${index}`}
                {...stylex.props(styles.item)}
              >
                <h3 {...stylex.props(styles.heading)}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    data-testid={`${ROOT}--trigger-${index}`}
                    onClick={() => toggle(index)}
                    {...stylex.props(
                      styles.trigger,
                      focusRing.ring,
                      reducedMotion.safe,
                    )}
                  >
                    <span>{t(entry.question)}</span>
                    <span
                      aria-hidden="true"
                      {...stylex.props(
                        styles.chevron,
                        open && styles.chevronOpen,
                      )}
                    >
                      <Icon name="chevron-down" size={18} />
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  hidden={!open}
                  data-testid={`${ROOT}--answer-${index}`}
                >
                  <p {...stylex.props(styles.answer)}>
                    {entry.needsEmail
                      ? t(entry.answer, { email: SITE_DATA.contactEmail })
                      : t(entry.answer)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
