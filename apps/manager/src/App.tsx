import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  LANGUAGES,
  formatPercent,
  type GameInfo,
  type LanguageCode,
  type ModStatus,
} from "@munchkin-multilang/core";

type LogLine = { id: number; text: string; kind: "info" | "error" };

let logId = 0;

/** The buildid this scaffold was checked against (2026-03-14). */
const KNOWN_BUILD_ID = "22202510";

async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T | null> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    console.warn(`invoke ${command} failed`, error);
    return null;
  }
}

export default function App() {
  const [game, setGame] = useState<GameInfo | null>(null);
  const [status, setStatus] = useState<ModStatus | null>(null);
  const [language, setLanguage] = useState<LanguageCode>("ru");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);

  const addLog = (text: string, kind: LogLine["kind"] = "info") => {
    setLog((prev) => [...prev.slice(-49), { id: ++logId, text, kind }]);
  };

  const selected = useMemo(
    () => LANGUAGES.find((item) => item.code === language),
    [language],
  );

  async function refreshStatus() {
    const result = await call<ModStatus>("get_status");
    if (result) setStatus(result);
  }

  async function detectGame() {
    setBusy(true);
    const result = await call<GameInfo>("detect_game");
    if (result) {
      setGame(result);
      addLog(
        result.detected
          ? `Игра найдена: ${result.path} (build ${result.buildId ?? "?"})`
          : "Игра не найдена. Укажите папку вручную (TODO).",
        result.detected ? "info" : "error",
      );
      await refreshStatus();
    } else {
      addLog(
        "Не удалось вызвать detect_game (браузерный режим или ошибка Tauri).",
        "error",
      );
    }
    setBusy(false);
  }

  async function installOrUpdate() {
    setBusy(true);
    addLog(`Установка/обновление языка: ${language}`);
    const result = await call<string>("install_mod", { language });
    if (result) {
      addLog(result);
      await refreshStatus();
    } else {
      addLog("install_mod пока заглушка: бэкенд не реализован.", "error");
    }
    setBusy(false);
  }

  useEffect(() => {
    void detectGame();
  }, []);

  return (
    <main className="app">
      <header className="header">
        <div>
          <h1>Munchkin Multilang</h1>
          <p className="subtitle">
            DX Mods · unofficial fan translation · MVP scaffold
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
            <dd>{game?.path ?? "не найдена"}</dd>
          </div>
          <div>
            <dt>Build</dt>
            <dd>{game?.buildId ?? "—"}</dd>
          </div>
          <div>
            <dt>Версия</dt>
            <dd>{game?.version ?? "—"}</dd>
          </div>
          <div>
            <dt>Строк переведено</dt>
            <dd>
              {status
                ? `${status.translatedLines} / ${status.totalLines}`
                : "—"}
            </dd>
          </div>
        </dl>
        {game?.detected && game.buildId && game.buildId !== KNOWN_BUILD_ID ? (
          <p className="warn">
            Build {game.buildId} отличается от проверенного {KNOWN_BUILD_ID}.
            Мод может не примениться; проверьте совместимость.
          </p>
        ) : null}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Языки</h2>
          <span className="hint">покрытие по данным аудита 2026-12</span>
        </div>
        <div className="language-grid">
          {LANGUAGES.map((item) => (
            <button
              type="button"
              key={item.code}
              className={`language ${item.code === language ? "language-selected" : ""}`}
              onClick={() => setLanguage(item.code)}
              disabled={busy}
            >
              <span className="language-native">{item.nativeLabel}</span>
              <span className="language-code">{item.code}</span>
              <span className="language-meta">
                {formatPercent(item.coverage)} ·{" "}
                {item.selectable ? "в меню игры" : "нужен Locale"}
              </span>
            </button>
          ))}
        </div>
        <p className="hint">
          MVP: русский. Остальные языки — после QA и решения по спросу. Языки
          без Locale-ассета требуют отдельной регистрации.
        </p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Установка</h2>
          <button
            type="button"
            onClick={installOrUpdate}
            disabled={busy || !selected}
          >
            Установить / обновить
          </button>
        </div>
        <p>
          Выбран язык: <strong>{selected?.nativeLabel ?? "—"}</strong> (
          {language}). Бэкенд установки — заглушка до реализации СА.
        </p>
        <ul className="log">
          {log.map((line) => (
            <li
              key={line.id}
              className={line.kind === "error" ? "log-error" : undefined}
            >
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
