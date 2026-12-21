import * as stylex from "@stylexjs/stylex";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { formatDate, formatFileSize } from "../../shared/lib/format";
import { useManagerInstall } from "../../shared/lib/manager-install";
import { managerDeepLink } from "../../shared/lib/manager-link";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { LinkButton } from "../../shared/ui/LinkButton";
import { ManagerInstallSteps } from "../../shared/ui/ManagerInstallSteps";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { SITE_DATA } from "../../shared/config/site";
import { focusRing } from "@munchkin-multilang/ui/tokens.stylex";
import { styles } from "./Download.styles";

export const ROOT = "Download";

export function Download() {
  const { t, locale } = useSiteI18n();
  const release = SITE_DATA.release;
  const { onClick: handleInstallClick, showFallback } = useManagerInstall(
    release ? release.manager : null,
  );

  return (
    <section id="download" data-testid={ROOT} {...stylex.props(styles.section)}>
      <Container>
        <SectionHeading
          title={t("Download")}
          lead={t(
            "Two ways to install: the Windows manager in two steps — download it once, then install the translation — or manually from the archive. All files are on GitHub Releases.",
          )}
        />

        {release ? (
          <div
            data-testid={`${ROOT}--release`}
            {...stylex.props(styles.content)}
          >
            <div {...stylex.props(styles.grid)}>
              <article
                data-testid={`${ROOT}--manager`}
                {...stylex.props(styles.card, styles.cardPrimary)}
              >
                <div {...stylex.props(styles.cardHead)}>
                  <div {...stylex.props(styles.cardTitleWrap)}>
                    <h3 {...stylex.props(styles.cardTitle)}>
                      {t("Manager for Windows")}
                    </h3>
                    <p {...stylex.props(styles.cardSubtitle)}>
                      {t("Portable .exe")}
                    </p>
                  </div>
                  <span aria-hidden="true" {...stylex.props(styles.cardIcon)}>
                    <Icon name="download" size={22} />
                  </span>
                </div>
                <p {...stylex.props(styles.meta)}>
                  {[
                    release.tag,
                    t("Released {date}", {
                      date: formatDate(locale, release.date),
                    }),
                    release.manager.size !== null
                      ? t("Size: {size}", {
                          size: formatFileSize(locale, release.manager.size),
                        })
                      : null,
                  ]
                    .filter((item): item is string => Boolean(item))
                    .join(" · ")}
                </p>
                <ul {...stylex.props(styles.featureList)}>
                  <li {...stylex.props(styles.featureItem)}>
                    <span
                      aria-hidden="true"
                      {...stylex.props(styles.featureIcon)}
                    >
                      <Icon name="shield" size={16} />
                    </span>
                    {t("Game files stay untouched")}
                  </li>
                  <li {...stylex.props(styles.featureItem)}>
                    <span
                      aria-hidden="true"
                      {...stylex.props(styles.featureIcon)}
                    >
                      <Icon name="refresh" size={16} />
                    </span>
                    {t("Survives game updates")}
                  </li>
                </ul>
                <div {...stylex.props(styles.cardActions)}>
                  <ManagerInstallSteps
                    managerUrl={release.manager.url}
                    managerAsset={release.manager.asset}
                    installHref={managerDeepLink("install", locale)}
                    onInstallClick={handleInstallClick}
                    downloadLabel={t("Download the manager")}
                    installLabel={t("Install translation")}
                    downloadTestId={`${ROOT}--manager-link`}
                    installTestId={`${ROOT}--manager-install`}
                    fullWidth
                  />
                  {showFallback ? (
                    <p
                      role="status"
                      data-testid={`${ROOT}--manager-fallback`}
                      {...stylex.props(styles.managerFallback)}
                    >
                      {t(
                        "If the manager is not installed yet, download and run it once — after that this button opens it directly.",
                      )}
                    </p>
                  ) : null}
                </div>
                <p
                  data-testid={`${ROOT}--manager-hint`}
                  {...stylex.props(styles.managerHint)}
                >
                  {t(
                    "If the manager is not installed yet, download and run it once — after that this button opens it directly.",
                  )}
                </p>
                <p
                  data-testid={`${ROOT}--all-translations`}
                  {...stylex.props(styles.managerHint)}
                >
                  {t(
                    "All 22 translations are installed at once — the selected language is only the initial one; switch languages in the game settings.",
                  )}
                </p>
                <p
                  data-testid={`${ROOT}--windows-warning`}
                  {...stylex.props(styles.managerHint)}
                >
                  {t(
                    "The manager is an unsigned fan-made .exe. If SmartScreen warns, click More info → Run anyway; antivirus may flag winhttp.dll (the BepInEx loader) — a false positive. Keep the exe in place: step 2 launches it. Download only from this site or GitHub Releases.",
                  )}
                </p>
              </article>

              <article
                data-testid={`${ROOT}--archive`}
                {...stylex.props(styles.card)}
              >
                <div {...stylex.props(styles.cardHead)}>
                  <div {...stylex.props(styles.cardTitleWrap)}>
                    <h3 {...stylex.props(styles.cardTitle)}>
                      {t("Manual install")}
                    </h3>
                    <p {...stylex.props(styles.cardSubtitle)}>
                      <span {...stylex.props(styles.fileName)}>
                        {release.archive.name}
                      </span>{" "}
                      · {formatFileSize(locale, release.archive.size)}
                    </p>
                  </div>
                  <span aria-hidden="true" {...stylex.props(styles.cardIcon)}>
                    <Icon name="database" size={22} />
                  </span>
                </div>
                <p {...stylex.props(styles.meta)}>
                  {[
                    release.tag,
                    t("Released {date}", {
                      date: formatDate(locale, release.date),
                    }),
                  ].join(" · ")}
                </p>
                <div {...stylex.props(styles.archiveActions)}>
                  <LinkButton
                    href={release.archive.url}
                    external
                    variant="secondary"
                    icon="download"
                    data-testid={`${ROOT}--archive-link`}
                  >
                    {t("Download main.7z")}
                  </LinkButton>
                </div>
                <details
                  data-testid={`${ROOT}--verify`}
                  {...stylex.props(styles.verify)}
                >
                  <summary
                    {...stylex.props(styles.verifySummary, focusRing.ring)}
                  >
                    {t("Verify download")}
                  </summary>
                  <div {...stylex.props(styles.verifyBody)}>
                    <div {...stylex.props(styles.fileLinks)}>
                      <a
                        href={release.manifestUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`${ROOT}--manifest`}
                        {...stylex.props(styles.inlineLink, focusRing.ring)}
                      >
                        {t("Manifest")}
                        <Icon name="external" size={16} />
                      </a>
                      <a
                        href={release.checksumsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`${ROOT}--checksums`}
                        {...stylex.props(styles.inlineLink, focusRing.ring)}
                      >
                        {t("SHA-256 checksums")}
                        <Icon name="external" size={16} />
                      </a>
                    </div>
                    <code {...stylex.props(styles.sha)}>
                      sha256: {release.archive.sha256}
                    </code>
                  </div>
                </details>
              </article>
            </div>

            <div data-testid={`${ROOT}--guide`} {...stylex.props(styles.guide)}>
              <h3 {...stylex.props(styles.guideTitle)}>
                {t("How to install manually")}
              </h3>
              <ol {...stylex.props(styles.guideSteps)}>
                <li {...stylex.props(styles.guideStep)}>
                  <span aria-hidden="true" {...stylex.props(styles.stepNumber)}>
                    1
                  </span>
                  <div {...stylex.props(styles.stepBody)}>
                    <p {...stylex.props(styles.stepText)}>
                      {t(
                        "In Steam right-click Munchkin Digital, choose Manage, then Browse local files.",
                      )}
                    </p>
                    <pre
                      data-testid={`${ROOT}--guide-path`}
                      dir="ltr"
                      {...stylex.props(styles.pathExample)}
                    >
                      {
                        "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Munchkin Digital\\"
                      }
                    </pre>
                  </div>
                </li>
                <li {...stylex.props(styles.guideStep)}>
                  <span aria-hidden="true" {...stylex.props(styles.stepNumber)}>
                    2
                  </span>
                  <div {...stylex.props(styles.stepBody)}>
                    <p {...stylex.props(styles.stepText)}>
                      {t(
                        "Download main.7z and extract everything into that folder, next to Munchkin.exe:",
                      )}
                    </p>
                    <pre
                      dir="ltr"
                      {...stylex.props(styles.folderTree)}
                    >{`Munchkin Digital\\
  Munchkin.exe
  BepInEx\\
  dotnet\\
  winhttp.dll
  doorstop_config.ini`}</pre>
                  </div>
                </li>
                <li {...stylex.props(styles.guideStep)}>
                  <span aria-hidden="true" {...stylex.props(styles.stepNumber)}>
                    3
                  </span>
                  <div {...stylex.props(styles.stepBody)}>
                    <p {...stylex.props(styles.stepText)}>
                      {t(
                        "Launch Munchkin Digital from Steam: the installed languages appear in the game settings. The first launch with the mod may take a minute or two longer.",
                      )}
                    </p>
                  </div>
                </li>
              </ol>
              <p {...stylex.props(styles.guideNote)}>
                {t(
                  "BepInEx, dotnet and the plugin folder sit next to the game. Nothing inside Munchkin_Data is modified.",
                )}
              </p>
            </div>
          </div>
        ) : (
          <div
            data-testid={`${ROOT}--coming-soon`}
            {...stylex.props(styles.panel, styles.comingSoon)}
          >
            <span aria-hidden="true" {...stylex.props(styles.comingIcon)}>
              <Icon name="download" size={24} />
            </span>
            <Badge tone="accent">{t("Coming soon")}</Badge>
            <p {...stylex.props(styles.comingText)}>
              {t(
                "The first public release is coming soon. In the meantime, follow the repository and GitHub Releases.",
              )}
            </p>
            <div {...stylex.props(styles.comingActions)}>
              <LinkButton
                href={SITE_DATA.links.releases}
                external
                variant="secondary"
                icon="code"
                data-testid={`${ROOT}--watch-releases`}
              >
                {t("Watch GitHub Releases")}
              </LinkButton>
            </div>
          </div>
        )}

        <div {...stylex.props(styles.footnote)}>
          <p {...stylex.props(styles.footnoteText)}>
            {t(
              "All downloads come from GitHub Releases. This page has no trackers and collects no data.",
            )}
          </p>
          {release ? (
            <a
              href={SITE_DATA.links.releases}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`${ROOT}--all-releases`}
              {...stylex.props(styles.inlineLink, focusRing.ring)}
            >
              {t("All releases")}
              <Icon name="external" size={16} />
            </a>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
