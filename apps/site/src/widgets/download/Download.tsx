import * as stylex from "@stylexjs/stylex";
import { useSiteI18n } from "../../shared/i18n/i18n";
import { formatDate, formatFileSize } from "../../shared/lib/format";
import { managerDeepLink } from "../../shared/lib/manager-link";
import { Badge } from "../../shared/ui/Badge";
import { Container } from "../../shared/ui/Container";
import { Icon } from "../../shared/ui/icons";
import { LinkButton } from "../../shared/ui/LinkButton";
import { SectionHeading } from "../../shared/ui/SectionHeading";
import { SITE_DATA } from "../../shared/config/site";
import { focusRing } from "@munchkin-multilang/ui/tokens.stylex";
import { styles } from "./Download.styles";

export const ROOT = "Download";

export function Download() {
  const { t, locale } = useSiteI18n();
  const release = SITE_DATA.release;

  return (
    <section id="download" data-testid={ROOT} {...stylex.props(styles.section)}>
      <Container>
        <SectionHeading
          title={t("Download")}
          lead={t(
            "Download the portable manager for Windows, or the archive for a manual install. All files are on GitHub Releases.",
          )}
        />

        {release ? (
          <div data-testid={`${ROOT}--release`} {...stylex.props(styles.panel)}>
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
                      {t("Portable .exe")} · {release.tag}
                    </p>
                  </div>
                  <span aria-hidden="true" {...stylex.props(styles.cardIcon)}>
                    <Icon name="download" size={22} />
                  </span>
                </div>
                <ul {...stylex.props(styles.metaList)}>
                  <li>
                    {t("Released {date}", {
                      date: formatDate(locale, release.date),
                    })}
                  </li>
                  {release.manager.size !== null ? (
                    <li>
                      {t("Size: {size}", {
                        size: formatFileSize(locale, release.manager.size),
                      })}
                    </li>
                  ) : null}
                </ul>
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
                  <LinkButton
                    href={managerDeepLink("install", locale)}
                    icon="download"
                    data-testid={`${ROOT}--manager-install`}
                  >
                    {t("Install translation")}
                  </LinkButton>
                  <LinkButton
                    href={release.manager.url}
                    external
                    variant="secondary"
                    icon="download"
                    data-testid={`${ROOT}--manager-link`}
                  >
                    {t("Download the manager")}
                  </LinkButton>
                  <LinkButton
                    href={release.pageUrl}
                    external
                    variant="ghost"
                    data-testid={`${ROOT}--release-page`}
                  >
                    {t("All releases")}
                  </LinkButton>
                </div>
                <div {...stylex.props(styles.managerFoot)}>
                  <p
                    data-testid={`${ROOT}--manager-hint`}
                    {...stylex.props(styles.managerHint)}
                  >
                    {t(
                      "If the manager is not installed yet, download and run it once — after that this button opens it directly.",
                    )}
                  </p>
                  <a
                    href={managerDeepLink("uninstall")}
                    data-testid={`${ROOT}--manager-uninstall`}
                    {...stylex.props(styles.inlineLink, focusRing.ring)}
                  >
                    {t("Remove mod via manager")}
                  </a>
                </div>
              </article>

              <article
                data-testid={`${ROOT}--archive`}
                {...stylex.props(styles.card)}
              >
                <div {...stylex.props(styles.cardHead)}>
                  <div {...stylex.props(styles.cardTitleWrap)}>
                    <h3 {...stylex.props(styles.cardTitle)}>
                      {t("Manual install archive")}
                    </h3>
                    <p {...stylex.props(styles.cardSubtitle)}>
                      {t("Version {version}", { version: release.tag })}
                    </p>
                  </div>
                  <span aria-hidden="true" {...stylex.props(styles.cardIcon)}>
                    <Icon name="database" size={22} />
                  </span>
                </div>
                <div {...stylex.props(styles.fileCard)}>
                  <span {...stylex.props(styles.fileName)}>
                    {release.archive.name}
                  </span>
                  <span {...stylex.props(styles.cardSubtitle)}>
                    {t("Released {date}", {
                      date: formatDate(locale, release.date),
                    })}{" "}
                    ·{" "}
                    {t("Size: {size}", {
                      size: formatFileSize(locale, release.archive.size),
                    })}
                  </span>
                  <div {...stylex.props(styles.fileLinks)}>
                    <LinkButton
                      href={release.archive.url}
                      external
                      variant="secondary"
                      icon="download"
                      data-testid={`${ROOT}--archive-link`}
                    >
                      {t("Download")}
                    </LinkButton>
                  </div>
                </div>
                <div {...stylex.props(styles.fileCard)}>
                  <span {...stylex.props(styles.fileLinks)}>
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
                  </span>
                  <span {...stylex.props(styles.sha)}>
                    sha256: {release.archive.sha256}
                  </span>
                </div>
              </article>
            </div>
            <div data-testid={`${ROOT}--guide`} {...stylex.props(styles.guide)}>
              <h4 {...stylex.props(styles.guideTitle)}>
                {t("How to install manually")}
              </h4>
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
          {release ? null : (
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
          )}
        </div>
      </Container>
    </section>
  );
}
