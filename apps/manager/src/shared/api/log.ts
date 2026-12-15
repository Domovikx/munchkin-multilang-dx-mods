import type { InterpolationVars } from "@munchkin-multilang/ui/i18n";
import type { MessageKey } from "../i18n/catalog";

export type LogKind = "info" | "warn" | "error" | "success";

/** Secondary log line stored as a catalog key + vars (re-localizes live). */
export interface LogDetailLine {
  readonly key: MessageKey;
  readonly vars?: InterpolationVars | undefined;
}

/** Log line stored as a catalog key + vars, so it re-localizes live. */
export interface LogEntryDraft {
  readonly kind: LogKind;
  readonly key: MessageKey;
  readonly vars?: InterpolationVars | undefined;
  /** Raw technical detail (backend message) kept as-is. */
  readonly detail?: string | undefined;
  /** Localized detail lines rendered under the entry. */
  readonly detailLines?: readonly LogDetailLine[] | undefined;
}

export interface LogEntry extends LogEntryDraft {
  readonly id: number;
}

export const MAX_LOG_ENTRIES = 200;
