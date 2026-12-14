import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  LANGUAGES,
  MVP_LANGUAGE,
  TARGET_LANGUAGES,
  formatPercent,
  type GameInfo,
  type LanguageCode,
  type ModStatus,
} from "@munchkin-multilang/core";

type LogLine = { id: number; text: string; kind: "info" | "warn" | "error" };

type ManagerStatus = ModStatus & {
  readonly installedLanguages: readonly string[];
};

type InstallReport = {
  readonly dryRun: boolean;
  readonly gameDir: string;
  readonly language: string;
  readonly copied: readonly string[];
  readonly skipped: readonly string[];
  readonly warnings: readonly string[];
  readonly log: readonly string[];
};

type UninstallReport = {
  readonly gameDir: string;
  readonly removed: readonly string[];
  readonly kept: readonly string[];
  readonly log: readonly string[];
};

let logId = 0;

/** The buildid this scaffold was checked against (2026-03-14). */
const KNOWN_BUILD_ID = "22202510";

/** First partial locale from the shared catalogue is the MVP target; nothing is hard-coded. */
function defaultLanguage(): LanguageCode {
  const target = LANGUAGES.find((item) => item.status === "partial");
  return (target ?? LANGUAGES[0])?.code ?? "en";
}

/** Font coverage required by the selected locale. The manager does not ship or patch fonts. */
function fontNote(code: LanguageCode): string {
  switch (code) {
    case "ru":
    case "uk":
      return "кириллица: нужен TMP-фолбэк с кириллическими глифами";
    case "pl":
    case "cs":
    case "tr":
      return "латинская диакритика: ą/č/ğ и подобные должны быть в шрифте";
    case "ja":
      return "CJK: нужен фолбэк с японскими иероглифами и каной";
    case "zh-CN":
    case "zh-TW":
      return "CJK: нужен фолбэк с китайскими иероглифами";
    case "ko":
      return "CJK: нужен фолбэк с хангылем";
    default:
      return "базовая латиница игры";
  }
}

type InvokeResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function invokeSafe<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<InvokeResult<T>> {
  try {
    return { ok: true, value: await invoke<T>(command, args) };
  } catch (error) {
    console.warn(`invoke ${command} failed`, error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export default function App() {
  const [game, setGame] = useState<GameInfo | null>(null);
  const [status, setStatus] = useState<ManagerStatus | null>(null);
  const [language, setLanguage] = useState<LanguageCode>(defaultLanguage);
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const [payloadDir, setPayloadDir] = useState("");
  const [dryRun, setDryRun] = useState(false);
  const [purgeBepInEx, setPurgeBepInEx] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);

  const addLog = (text: string, kind: LogLine["kind"] = "info") => {
    setLog((prev) => [...prev.slice(-149), { id: ++logId, text, kind }]);
  };

  const selected = useMemo(
    () => LANGUAGES.find((item) => item.code === language),
    [language],
  );

  const visibleLanguages = useMemo(
    () =>
      showAllLanguages
        ? LANGUAGES
        : LANGUAGES.filter((item) =>
            (TARGET_LANGUAGES as readonly string[]).includes(item.code),
          ),
    [showAllLanguages],
  );

  const installedLanguages = status?.installedLanguages ?? [];
  const selectedInstalled = installedLanguages.includes(language);
  const buildMismatch =
    game?.detected && game.buildId && game.buildId !== KNOWN_BUILD_ID;

  async function refreshStatus(code: LanguageCode) {
    const result = await invokeSafe<ManagerStatus>("get_status", {
      language: code,
    });
    if (result.ok) {
      setStatus(result.value);
    }
  }

  async function detectGame() {
    setBusy(true);
    const result = await invokeSafe<GameInfo>("detect_game");
    if (!result.ok) {
      addLog(`Не удалось определить игру: ${result.error}`, "error");
      setBusy(false);
      return;
    }
    const info = result.value;
    setGame(info);
    if (info.detected) {
      addLog(
        `Игра найдена: ${info.path} (build ${info.buildId ?? "?"})`,
        "info",
      );
      await refreshStatus(language);
    } else {
      setStatus(null);
      addLog(
        "Игра не найдена. Задайте MUNCHKIN_DIR или установите Munchkin Digital в Steam.",
        "error",
      );
    }
    setBusy(false);
  }

  async function installFromFolder() {
    const dir = payloadDir.trim();
    if (!dir) {
      addLog("Укажите папку payload.", "error");
      return;
    }
    if (!selected) return;
    setBusy(true);
    addLog(
      `${dryRun ? "Проверка" : "Установка"}: ${selected.nativeLabel} (${language}) из ${dir}`,
    );
    const result = await invokeSafe<InstallReport>("install_mod", {
      payloadDir: dir,
      language,
      dryRun,
    });
    if (!result.ok) {
      addLog(`Ошибка установки: ${result.error}`, "error");
      setBusy(false);
      return;
    }
    const report = result.value;
    for (const line of report.log) addLog(line);
    for (const warning of report.warnings)
      addLog(`Внимание: ${warning}`, "warn");
    for (const skipped of report.skipped) addLog(`Пропущено: ${skipped}`);
    addLog(
      report.dryRun
        ? "Dry-run завершён: файловая система не изменена."
        : `Готово: скопировано ${report.copied.length} файлов.`,
    );
    if (!report.dryRun) {
      setDryRun(false);
      await refreshStatus(language);
    }
    setBusy(false);
  }

  async function uninstallMod() {
    setBusy(true);
    addLog(purgeBepInEx ? "Удаление мода вместе с BepInEx…" : "Удаление мода…");
    const result = await invokeSafe<UninstallReport>("uninstall_mod", {
      purgeBepinex: purgeBepInEx,
    });
    if (!result.ok) {
      addLog(`Ошибка удаления: ${result.error}`, "error");
      setBusy(false);
      return;
    }
    for (const line of result.value.log) addLog(line);
    for (const kept of result.value.kept) addLog(`Оставлено: ${kept}`);
    setPurgeBepInEx(false);
    await refreshStatus(language);
    setBusy(false);
  }

  useEffect(() => {
    void detectGame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (game?.detected) void refreshStatus(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  return (
    <main className="app">
      <header className="header">
        <div>
          <h1>Munchkin Multilang</h1>
          <p className="subtitle">
            DX Mods · unofficial fan translation · MVP manager
          </p>
        </div>
        <span
          className={`pill ${status?.installed ? "pill-ok" : "pill-muted"}`}
        >
          {status?.installed ? "мод установлен" : "мод не установлен"}
        </span>
      </header>

      <section className="card">
        <div className="card-head">
          <h2>Игра</h2>
          <button type="button" onClick={detectGame} disabled={busy}>
            Найти игру
          </button>
        </div>
        <dl className="facts">
          <div>
            <dt>Папка</dt>
            <dd>{game?.path || "не найдена"}</dd>
          </div>
          <div>
            <dt>Build</dt>
            <dd>{game?.buildId ?? "—"}</dd>
          </div>
          <div>
            <dt>Версия игры</dt>
            <dd>{game?.version ?? "—"}</dd>
          </div>
          <div>
            <dt>Проверенный build</dt>
            <dd>{KNOWN_BUILD_ID}</dd>
          </div>
        </dl>
        {buildMismatch ? (
          <p className="warn">
            Build {game?.buildId} отличается от проверенного {KNOWN_BUILD_ID}.
            Мод может не примениться; проверьте совместимость.
          </p>
        ) : null}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Состояние мода</h2>
          <span className="hint">все 15 локалей из общего каталога</span>
        </div>
        <dl className="facts">
          <div>
            <dt>Плагин</dt>
            <dd>{status?.installed ? "установлен" : "не установлен"}</dd>
          </div>
          <div>
            <dt>Версия мода</dt>
            <dd>{status?.modVersion ?? "—"}</dd>
          </div>
          <div>
            <dt>Языки в моде</dt>
            <dd>
              {installedLanguages.length ? installedLanguages.join(", ") : "—"}
            </dd>
          </div>
          <div>
            <dt>Выбранный язык</dt>
            <dd>
              {selected ? `${selected.nativeLabel} (${selected.code})` : "—"}
            </dd>
          </div>
          <div>
            <dt>Покрытие перевода (аудит)</dt>
            <dd>{selected ? formatPercent(selected.coverage) : "—"}</dd>
          </div>
          <div>
            <dt>Строк в файле языка</dt>
            <dd>
              {status
                ? `${status.translatedLines} / ${status.totalLines}`
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Покрытие установленного файла</dt>
            <dd>
              {status && status.totalLines > 0
                ? formatPercent(status.translatedLines / status.totalLines)
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Runtime</dt>
            <dd>
              {status?.runtimeLoaded
                ? "загружен по логу BepInEx"
                : status?.installed
                  ? "нет отметки в логе"
                  : "—"}
            </dd>
          </div>
          <div>
            <dt>Шрифт</dt>
            <dd>{selected ? fontNote(selected.code) : "—"}</dd>
          </div>
        </dl>
        {status?.installed && !selectedInstalled ? (
          <p className="warn">
            Мод установлен, но файла языка {language} в нём нет. Установите
            payload с languages/{language}.txt.
          </p>
        ) : null}
        <p className="hint">
          Менеджер не меняет шрифты игры. Если в выбранной локали видны «тофу»
          вместо символов — нужен шрифтовой фолбэк в runtime (см. README).
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Языки</h2>
          <button
            type="button"
            onClick={() => setShowAllLanguages((value) => !value)}
            disabled={busy}
          >
            {showAllLanguages
              ? `Только цели (${TARGET_LANGUAGES.length})`
              : `Все локали (${LANGUAGES.length})`}
          </button>
        </div>
        <p className="hint">
          {showAllLanguages
            ? "Каталог игры: 11 выбираемых в меню + 4 таблицы без Locale-ассета + be с force-language. Это не список целей перевода."
            : `Рабочие языки проекта (${TARGET_LANGUAGES.length}). de/fr/es/tr уже официальные и сюда не входят; en — база. Полный список и приоритет — docs/translation/languages.md.`}
        </p>
        <div className="language-grid">
          {visibleLanguages.map((item) => (
            <button
              type="button"
              key={item.code}
              className={`language ${item.code === language ? "language-selected" : ""}`}
              onClick={() => setLanguage(item.code)}
              disabled={busy}
            >
              <span className="language-native">{item.nativeLabel}</span>
              <span className="language-code">
                {item.code}
                {item.code === MVP_LANGUAGE ? " · MVP" : ""}
              </span>
              <span className="language-meta">
                {formatPercent(item.coverage)} ·{" "}
                {item.selectable ? "в меню игры" : "нужен Locale"}
                {installedLanguages.includes(item.code) ? " · установлен" : ""}
              </span>
            </button>
          ))}
        </div>
        <p className="hint">
          Устанавливать можно любую из 15 локалей (файл languages/
          {"<code>"}.txt в payload). Локали без Locale-ассета требуют отдельной
          регистрации в меню игры.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Установка из папки</h2>
        </div>
        <div className="field">
          <label htmlFor="payload-path">Папка payload</label>
          <input
            id="payload-path"
            type="text"
            value={payloadDir}
            placeholder="C:\path\to\payload"
            onChange={(event) => setPayloadDir(event.target.value)}
            disabled={busy}
          />
        </div>
        <p className="hint">
          Ожидается BepInEx/, winhttp.dll, doorstop_config.ini и languages/
          {"<code>"}.txt. Другие файлы и папки payload игнорируются; в
          Munchkin_Data не пишется ничего.
        </p>
        <div className="actions">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={dryRun}
              onChange={(event) => setDryRun(event.target.checked)}
              disabled={busy}
            />
            только проверить (dry-run)
          </label>
          <button
            type="button"
            onClick={installFromFolder}
            disabled={busy || !selected}
          >
            {dryRun ? "Проверить установку" : "Установить из папки"}
          </button>
        </div>
        <div className="actions">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={purgeBepInEx}
              onChange={(event) => setPurgeBepInEx(event.target.checked)}
              disabled={busy}
            />
            удалить BepInEx и загрузчик (если чужих плагинов нет)
          </label>
          <button
            type="button"
            className="button-danger"
            onClick={uninstallMod}
            disabled={busy}
          >
            Удалить мод
          </button>
        </div>
        <p className="hint">
          Удаление по умолчанию убирает только
          BepInEx/plugins/MunchkinMultilang. Чужие плагины не затрагиваются.
        </p>
        <ul className="log">
          {log.map((line) => (
            <li key={line.id} className={`log-${line.kind}`}>
              {line.text}
            </li>
          ))}
        </ul>
      </section>

      <footer className="footer">
        <p>
          Неофициальная фан-работа. Не связана с Dire Wolf Digital и Steve
          Jackson Games. Munchkin — товарный знак Steve Jackson Games. Нужна
          купленная копия игры. Файлы бесплатны; донаты не оплата контента. «Как
          есть», без гарантий. Takedown: Issues или domovikx@gmail.com.
        </p>
        <p className="hint">
          Код — MIT · перевод — CC BY-NC 4.0 · шрифты — OFL 1.1 · см. LICENSE,
          NOTICE-FANWORK.md, THIRD-PARTY-NOTICES.md.
        </p>
      </footer>
    </main>
  );
}
