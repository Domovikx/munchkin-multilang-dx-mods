import * as stylex from "@stylexjs/stylex";
import type { GameInfo, StatusInfo, UpdateCheck } from "../../shared/api/types";
import { compatibilityKey } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import { IconRefresh, IconSearch } from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./GameCard.styles";

export const ROOT = "GameCard";

export interface GameCardProps {
  readonly game: GameInfo | null;
  readonly status: StatusInfo | null;
  readonly update: UpdateCheck | null;
  readonly loading: boolean;
  readonly onRefresh: () => void;
}

export function GameCard({
  game,
  status,
  update,
  loading,
  onRefresh,
}: GameCardProps) {
  const { t } = useI18n();
  const detected = game?.detected === true;
  const buildStatus = update?.buildStatus ?? "unknown";
  const compatibilityTone =
    buildStatus === "compatible"
      ? styles.badgeOk
      : buildStatus === "incompatible"
        ? styles.badgeDanger
        : styles.badgeNeutral;
  const installed = status?.installed === true;
  const installedLanguages = status?.installedLanguages ?? [];

  return (
    <section {...rootTestId(ROOT)} {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.head)}>
        <h2 {...stylex.props(styles.heading)}>{t("Game")}</h2>
        <button
          type="button"
          {...stylex.props(styles.refreshButton, focusable, motionSafe)}
          data-testid={testId(ROOT, "refresh")}
          onClick={onRefresh}
          disabled={loading}
        >
          <IconRefresh size={16} />
          {t("Refresh status")}
        </button>
      </div>

      {!game ? (
        <p
          {...stylex.props(styles.loading)}
          data-testid={testId(ROOT, "finding")}
        >
          {t("Finding your game…")}
        </p>
      ) : !detected ? (
        <div
          {...stylex.props(styles.empty)}
          data-testid={testId(ROOT, "not-found")}
        >
          <span {...stylex.props(styles.emptyIcon)}>
            <IconSearch size={28} />
          </span>
          <div>
            <p {...stylex.props(styles.emptyTitle)}>{t("Game not found")}</p>
            <p {...stylex.props(styles.emptyHint)}>
              {t(
                "Install Munchkin Digital in Steam or select the game folder manually.",
              )}
            </p>
          </div>
        </div>
      ) : (
        <>
          <dl {...stylex.props(styles.facts)}>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Game folder")}</dt>
              <dd
                {...stylex.props(styles.value, styles.mono)}
                data-testid={testId(ROOT, "path")}
              >
                {game.path}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Build ID")}</dt>
              <dd
                {...stylex.props(styles.value)}
                data-testid={testId(ROOT, "build")}
              >
                {game.buildId ?? t("Unknown")}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Compatibility")}</dt>
              <dd {...stylex.props(styles.value)}>
                <span {...stylex.props(styles.badgeRow)}>
                  <span
                    {...stylex.props(styles.badge, compatibilityTone)}
                    data-testid={testId(ROOT, "compatibility")}
                  >
                    {t(compatibilityKey(buildStatus))}
                  </span>
                  {update ? (
                    <span {...stylex.props(styles.range)}>
                      {update.manifest.gameBuildMin ===
                      update.manifest.gameBuildMax
                        ? t("Tested build: {build}", {
                            build: update.manifest.gameBuildMin,
                          })
                        : t("Tested builds: {min} – {max}", {
                            min: update.manifest.gameBuildMin,
                            max: update.manifest.gameBuildMax,
                          })}
                    </span>
                  ) : null}
                </span>
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Mod status")}</dt>
              <dd {...stylex.props(styles.value)}>
                <span
                  {...stylex.props(
                    styles.badge,
                    installed ? styles.badgeOk : styles.badgeNeutral,
                  )}
                  data-testid={testId(ROOT, "mod-status")}
                >
                  {t(installed ? "Installed" : "Not installed")}
                </span>
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Mod version")}</dt>
              <dd
                {...stylex.props(styles.value)}
                data-testid={testId(ROOT, "version")}
              >
                {status?.modVersion ?? "—"}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Installed languages")}</dt>
              <dd
                {...stylex.props(styles.value, styles.mono)}
                data-testid={testId(ROOT, "installed-languages")}
              >
                {installedLanguages.length > 0
                  ? installedLanguages.join(", ")
                  : "—"}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Active language")}</dt>
              <dd
                {...stylex.props(styles.value)}
                data-testid={testId(ROOT, "active-language")}
              >
                {status?.language ?? "—"}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Runtime")}</dt>
              <dd
                {...stylex.props(styles.value)}
                data-testid={testId(ROOT, "runtime")}
              >
                {installed
                  ? t(
                      status?.runtimeLoaded
                        ? "Runtime loaded"
                        : "Runtime not detected",
                    )
                  : "—"}
              </dd>
            </div>
            <div {...stylex.props(styles.fact)}>
              <dt {...stylex.props(styles.term)}>{t("Plugin")}</dt>
              <dd {...stylex.props(styles.value)}>
                {installed ? t("Installed") : t("Missing")}
              </dd>
            </div>
          </dl>
          {buildStatus === "incompatible" && update ? (
            <p
              {...stylex.props(styles.warning)}
              data-testid={testId(ROOT, "compat-warning")}
            >
              {update.manifest.gameBuildMin === update.manifest.gameBuildMax
                ? t("Build {build} does not match the tested build {tested}.", {
                    build: game.buildId ?? "?",
                    tested: update.manifest.gameBuildMin,
                  })
                : t(
                    "Build {build} is outside the tested range {min} – {max}.",
                    {
                      build: game.buildId ?? "?",
                      min: update.manifest.gameBuildMin,
                      max: update.manifest.gameBuildMax,
                    },
                  )}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
