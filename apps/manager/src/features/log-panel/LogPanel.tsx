import * as stylex from "@stylexjs/stylex";
import type { LogEntry } from "../../shared/api/log";
import { useI18n } from "../../shared/i18n";
import { IconTerminal, IconTrash } from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./LogPanel.styles";

export const ROOT = "LogPanel";

export interface LogPanelProps {
  readonly entries: readonly LogEntry[];
  readonly expanded: boolean;
  readonly onClear: () => void;
}

function kindStyle(kind: LogEntry["kind"]) {
  switch (kind) {
    case "success":
      return styles.entrySuccess;
    case "error":
      return styles.entryError;
    case "warn":
      return styles.entryWarn;
    default:
      return styles.entryInfo;
  }
}

export function LogPanel({ entries, expanded, onClear }: LogPanelProps) {
  const { t } = useI18n();

  return (
    <section
      {...rootTestId(ROOT)}
      {...stylex.props(styles.panel)}
      id="manager-log"
      aria-label={t("Log")}
    >
      <div {...stylex.props(styles.head)}>
        <div {...stylex.props(styles.titleWrap)}>
          <IconTerminal size={22} />
          <h2 {...stylex.props(styles.title)}>{t("Log")}</h2>
        </div>
        <div {...stylex.props(styles.tools)}>
          <button
            type="button"
            {...stylex.props(styles.button, focusable, motionSafe)}
            data-testid={testId(ROOT, "clear")}
            onClick={onClear}
            disabled={entries.length === 0}
          >
            <IconTrash size={16} />
            {t("Clear log")}
          </button>
        </div>
      </div>
      {entries.length === 0 ? (
        <p {...stylex.props(styles.empty)} data-testid={testId(ROOT, "empty")}>
          {t("No log entries yet.")}
        </p>
      ) : (
        <ul
          {...stylex.props(styles.list)}
          data-testid={testId(ROOT, "entries")}
          data-expanded={expanded ? "true" : "false"}
          style={expanded ? { maxHeight: "420px" } : undefined}
        >
          {entries.map((entry) => (
            <li
              key={entry.id}
              {...stylex.props(styles.entry, kindStyle(entry.kind))}
              data-testid={testId(ROOT, `entry-${entry.id}`)}
              data-kind={entry.kind}
            >
              <span>{t(entry.key, entry.vars)}</span>
              {entry.detail ? (
                <p {...stylex.props(styles.detail)}>{entry.detail}</p>
              ) : null}
              {(entry.detailLines ?? []).map((line, index) => (
                <p
                  key={`${line.key}-${index}`}
                  {...stylex.props(styles.detail)}
                  data-testid={testId(ROOT, `detail-${entry.id}-${index}`)}
                >
                  {t(line.key, line.vars)}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
