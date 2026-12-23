import { useId, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { SITE_DATA } from "../../shared/config/site";
import { useSiteI18n, type SiteCatalogKey } from "../../shared/i18n/i18n";
import { managerDeepLink } from "../../shared/lib/manager-link";
import { useDeepLinkAttempt } from "../../shared/lib/use-deep-link-attempt";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { styles } from "./Faq.styles";

export const ROOT = "Faq";

const UNINSTALL_HREF = managerDeepLink("uninstall");

interface FaqEntry {
  readonly question: SiteCatalogKey;
  readonly answer: SiteCatalogKey;
  readonly needsEmail?: boolean;
  readonly link?: {
    readonly label: SiteCatalogKey;
    readonly href: string;
  };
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
      "Windows 10 or 11 and the Steam version of Munchkin Digital. The manager is a portable .exe: it needs no admin rights unless the game folder is protected, and it installs everything else the mod needs.",
  },
  {
    question: "Windows warns about the manager — is it safe?",
    answer:
      "The manager is an unsigned fan-made .exe. If SmartScreen warns, click More info → Run anyway; antivirus may flag winhttp.dll (the BepInEx loader) — a false positive. Keep the exe in place: step 2 launches it. Download only from this site or GitHub Releases.",
  },
  {
    question: "Do I need to choose a translation language?",
    answer:
      "All 22 translations are installed at once — the selected language is only the initial one; switch languages in the game settings.",
  },
  {
    question: "Where does it install?",
    answer:
      "The manager adds the mod's own files to the game folder: BepInEx, dotnet, the plugin and two loader files (winhttp.dll and doorstop_config.ini). Files of the game itself, including Munchkin_Data, are not modified. If Steam's file verification removes the loader files, reinstall the mod from the manager.",
  },
  {
    question: "What happens after a game update?",
    answer:
      "The translation usually keeps working after game updates. If an update breaks it, install a fresh mod release from the manager — your language choice is kept.",
  },
  {
    question: "Does multiplayer still work?",
    answer:
      "The mod changes displayed text only. It does not affect gameplay, matchmaking or account data. Use it at your own risk and follow the game's terms of service.",
  },
  {
    question: "Which languages are included?",
    answer:
      "23 languages are available in the game: English plus 22 complete translations — Russian, Belarusian, Polish, Italian, Czech, Japanese, Simplified Chinese, Traditional Chinese, Ukrainian, Korean, Portuguese, Portuguese (Brazil), German, French, Spanish, Turkish, Dutch, Swedish, Danish, Finnish, Hebrew and Catalan.",
  },
  {
    question: "Can I help translate?",
    answer:
      "Yes. All 22 translations are complete, so the most useful help now is proofreading: report awkward wording or mistakes in GitHub Issues, or send a pull request with fixes.",
  },
  {
    question: "Where are the source and licenses?",
    answer:
      "The code is MIT, the translation is CC BY-NC 4.0, and the fonts are OFL 1.1. Everything is linked in the footer.",
  },
  {
    question: "How do I remove the translation?",
    answer:
      "Open the manager and remove the mod — it deletes only the files the mod added. The game itself is not changed.",
    link: {
      label: "Remove mod via manager",
      href: UNINSTALL_HREF,
    },
  },
];

export function Faq() {
  const { t, locale } = useSiteI18n();
  const baseId = useId();
  const [openItems, setOpenItems] = useState<ReadonlySet<number>>(
    () => new Set([0]),
  );
  const { phase: uninstallPhase, handleClick: handleUninstallClick } =
    useDeepLinkAttempt(`${UNINSTALL_HREF}#${locale}`);
  const uninstallStatus =
    uninstallPhase === "pending" || uninstallPhase === "left"
      ? t(
          "Opening the manager… If the browser asks for confirmation, choose “Open”.",
        )
      : uninstallPhase === "fallback"
        ? t(
            "Nothing opened? Click “{download}” (step 1), run the downloaded file once, then click this button again. You can also install from the manager window itself.",
            { download: t("Download the manager") },
          )
        : null;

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
                  <div {...stylex.props(styles.answerBody)}>
                    <p {...stylex.props(styles.answer)}>
                      {entry.needsEmail
                        ? t(entry.answer, { email: SITE_DATA.contactEmail })
                        : t(entry.answer)}
                    </p>
                    {entry.link ? (
                      <>
                        <a
                          href={entry.link.href}
                          data-testid={`${ROOT}--uninstall`}
                          aria-describedby={`${ROOT}--uninstall-status`}
                          onClick={handleUninstallClick}
                          {...stylex.props(styles.answerLink, focusRing.ring)}
                        >
                          {t(entry.link.label)}
                        </a>
                        <p
                          id={`${ROOT}--uninstall-status`}
                          role="status"
                          aria-live="polite"
                          aria-atomic="true"
                          data-testid={`${ROOT}--uninstall-status`}
                          {...stylex.props(
                            styles.status,
                            uninstallStatus !== null && styles.statusVisible,
                          )}
                        >
                          {uninstallStatus}
                        </p>
                      </>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
