import type { LogEntry, LogEntryDraft } from "../shared/api/log";
import { MAX_LOG_ENTRIES } from "../shared/api/log";
import type {
  ApiError,
  GameInfo,
  ProgressEvent,
  StatusInfo,
  UpdateCheck,
  VerifyReport,
} from "../shared/api/types";
import { errorKeyVars } from "../shared/i18n/catalog";
import { resolveSelectedLanguage, type OperationKind } from "./flow";

export type DialogState = "none" | "confirm-uninstall";

export interface Operation {
  readonly kind: OperationKind;
}

export interface AppState {
  readonly game: GameInfo | null;
  readonly status: StatusInfo | null;
  readonly update: UpdateCheck | null;
  readonly selectedLanguage: string | null;
  readonly offlinePayloadDir: string;
  readonly dryRun: boolean;
  readonly purgeBepInEx: boolean;
  readonly busy: Operation | null;
  readonly progress: ProgressEvent | null;
  readonly error: ApiError | null;
  readonly errorContext: OperationKind | null;
  readonly log: readonly LogEntry[];
  readonly nextLogId: number;
  readonly dialog: DialogState;
  readonly logExpanded: boolean;
  readonly lastVerify: VerifyReport | null;
}

export const initialState: AppState = {
  game: null,
  status: null,
  update: null,
  selectedLanguage: null,
  offlinePayloadDir: "",
  dryRun: false,
  purgeBepInEx: false,
  busy: null,
  progress: null,
  error: null,
  errorContext: null,
  log: [],
  nextLogId: 1,
  dialog: "none",
  logExpanded: false,
  lastVerify: null,
};

export type AppAction =
  | { type: "operationStarted"; kind: OperationKind }
  | {
      type: "gameLoaded";
      game: GameInfo;
      status: StatusInfo | null;
      update: UpdateCheck | null;
      log?: readonly LogEntryDraft[];
    }
  | { type: "statusLoaded"; status: StatusInfo }
  | {
      type: "updateLoaded";
      update: UpdateCheck;
      status?: StatusInfo | null;
      log?: readonly LogEntryDraft[];
    }
  | { type: "operationProgress"; event: ProgressEvent }
  | {
      type: "operationFinished";
      kind: OperationKind;
      log?: readonly LogEntryDraft[];
    }
  | {
      type: "operationFailed";
      error: ApiError;
      context: OperationKind;
      log?: readonly LogEntryDraft[];
    }
  | { type: "errorCleared" }
  | { type: "logAppended"; entries: readonly LogEntryDraft[] }
  | { type: "logCleared" }
  | { type: "languageSelected"; language: string }
  | { type: "payloadDirChanged"; value: string }
  | { type: "dryRunChanged"; value: boolean }
  | { type: "purgeChanged"; value: boolean }
  | { type: "dialogChanged"; dialog: DialogState }
  | { type: "logExpandedChanged"; expanded: boolean }
  | { type: "verifyLoaded"; report: VerifyReport };

export function errorLogDraft(error: ApiError): LogEntryDraft {
  const info = errorKeyVars(error);
  return {
    kind: "error",
    key: info.key,
    vars: info.vars,
    detail: info.known ? undefined : error.message,
  };
}

function withLog(
  state: AppState,
  drafts: readonly LogEntryDraft[],
): Pick<AppState, "log" | "nextLogId"> {
  if (drafts.length === 0) {
    return { log: state.log, nextLogId: state.nextLogId };
  }
  let nextId = state.nextLogId;
  const entries: LogEntry[] = drafts.map((draft) => ({
    ...draft,
    id: nextId++,
  }));
  const combined = [...state.log, ...entries];
  return {
    log: combined.slice(Math.max(0, combined.length - MAX_LOG_ENTRIES)),
    nextLogId: nextId,
  };
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "operationStarted":
      return {
        ...state,
        busy: { kind: action.kind },
        error: null,
        errorContext: null,
        progress: null,
      };
    case "operationProgress":
      return state.busy ? { ...state, progress: action.event } : state;
    case "operationFinished":
      return {
        ...state,
        busy: null,
        progress: null,
        ...withLog(state, action.log ?? []),
      };
    case "operationFailed":
      return {
        ...state,
        busy: null,
        progress: null,
        error: action.error,
        errorContext: action.context,
        ...withLog(state, [errorLogDraft(action.error), ...(action.log ?? [])]),
      };
    case "errorCleared":
      return { ...state, error: null, errorContext: null };
    case "logAppended":
      return { ...state, ...withLog(state, action.entries) };
    case "logCleared":
      return { ...state, log: [] };
    case "gameLoaded": {
      const manifest = action.update?.manifest ?? null;
      const selectedLanguage = resolveSelectedLanguage(
        state.selectedLanguage,
        state.selectedLanguage,
        action.status,
        manifest,
      );
      return {
        ...state,
        game: action.game,
        status: action.status,
        update: action.update,
        selectedLanguage,
        lastVerify: null,
        ...withLog(state, action.log ?? []),
      };
    }
    case "statusLoaded":
      return {
        ...state,
        status: action.status,
        selectedLanguage: resolveSelectedLanguage(
          state.selectedLanguage,
          state.selectedLanguage,
          action.status,
          state.update?.manifest ?? null,
        ),
      };
    case "updateLoaded": {
      const status = action.status === undefined ? state.status : action.status;
      return {
        ...state,
        update: action.update,
        status,
        selectedLanguage: resolveSelectedLanguage(
          state.selectedLanguage,
          state.selectedLanguage,
          status,
          action.update.manifest,
        ),
        ...withLog(state, action.log ?? []),
      };
    }
    case "languageSelected":
      return { ...state, selectedLanguage: action.language };
    case "payloadDirChanged":
      return { ...state, offlinePayloadDir: action.value };
    case "dryRunChanged":
      return { ...state, dryRun: action.value };
    case "purgeChanged":
      return { ...state, purgeBepInEx: action.value };
    case "dialogChanged":
      return { ...state, dialog: action.dialog };
    case "logExpandedChanged":
      return { ...state, logExpanded: action.expanded };
    case "verifyLoaded":
      return { ...state, lastVerify: action.report };
    default:
      return state;
  }
}

export function isBusy(state: AppState): boolean {
  return state.busy !== null;
}

export function hasGame(state: AppState): boolean {
  return state.game?.detected === true;
}

export function isInstalled(state: AppState): boolean {
  return state.status?.installed === true;
}

export function canInstall(state: AppState): boolean {
  return (
    hasGame(state) && state.busy === null && state.selectedLanguage !== null
  );
}

export function updateAvailable(state: AppState): boolean {
  return state.update?.updateAvailable === true;
}

export function primaryActionKind(state: AppState): "install" | "update" {
  return isInstalled(state) && updateAvailable(state) ? "update" : "install";
}
