# Deep links с лендинга в менеджер — E2E/верификация (2026-12-17)

Спека: [`specs/2026-12-17-manager-deeplink-install.md`](../../../specs/2026-12-17-manager-deeplink-install.md).

## Что проверено

| Область                                                                                | Команда/проверка                                                                                    | Результат                                           |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Rust `deep_link` (argv, URL-валидация, IPC-приветствие, HKCU-ключ в тестовом подключе) | `cd apps/manager/src-tauri && cargo test`                                                           | 14 passed                                           |
| Rust clippy                                                                            | `cargo clippy --all-targets -- -D warnings` (manager и workspace)                                   | clean                                               |
| Rust workspace                                                                         | `cargo test --workspace`                                                                            | 55 passed                                           |
| TS unit (deep-link parser/resolver, manager-link helper, остальные)                    | `npm test`                                                                                          | 156 passed (15 files)                               |
| TypeScript                                                                             | `npm run typecheck`                                                                                 | clean                                               |
| Lint / формат                                                                          | `npm run lint`, `npm run format:check`                                                              | clean                                               |
| Manager E2E (mock, headless)                                                           | `npm run e2e:manager`                                                                               | 43 passed (38 существующих + 5 deep-link)           |
| Site E2E (headless)                                                                    | `npm run e2e:site`                                                                                  | 32 passed                                           |
| Site build                                                                             | `npm run build:site`                                                                                | clean                                               |
| Runtime SelfTest                                                                       | `dotnet run --project runtime/MunchkinMultilang.SelfTest`                                           | 82 passed                                           |
| PO / QA / fonts / release                                                              | `npm run test:po`, `npm run test:qa`, `npm run fonts:audit`, `node --test tools/release/*.test.mts` | 7 / 38 passed (3 skipped) / all covered / 35 passed |

## Что покрыто E2E

- Manager (`apps/manager/e2e/deep-link.spec.ts`):
  - стартовый `munchkin-multilang://install?lang=de` выбирает немецкий язык,
    запускает установку и завершает её;
  - deep link после boot выбирает язык и запускает установку;
  - `munchkin-multilang://uninstall` открывает `ConfirmDialog`; отмена сохраняет
    мод, подтверждение удаляет;
  - ссылка во время занятой операции ждёт освобождения, побеждает последняя;
  - `https:`, `file:`, `javascript:`, неизвестный маршрут и лишние сегменты
    игнорируются, ручной сценарий продолжает работать.
- Landing (`apps/site/e2e/locales.spec.ts`, `site.spec.ts`):
  - все 23 локали: `Hero--manager-install` и `Download--manager-install` ведут на
    `munchkin-multilang://install` (с `?lang=<locale>` для не-en, без параметра для
    en), `Download--manager-uninstall` — на `munchkin-multilang://uninstall`;
  - подсказка про первый запуск менеджера переведена на все 22 локали;
  - при отсутствии релиза deep-link кнопок нет, fallback не ломается;
  - старая проверка якоря «Языки» переведена на ссылку в шапке (desktop).

## Ручная проверка (pending владелец)

GUI/exe не запускались на рабочем столе владельца. После установки нового
релиза нужно один раз запустить `MunchkinMultilang-Manager-v2026.12.17-0515.exe`,
убедиться, что в `HKCU\Software\Classes\munchkin-multilang\shell\open\command`
прописан путь к exe, и проверить открытие `munchkin-multilang://install?lang=ru`
и `munchkin-multilang://uninstall`. Регистрация HKCU проверена отдельным
Rust-тестом на временном подключе `Software\Classes\_mlx_test_deeplink_<pid>`.
