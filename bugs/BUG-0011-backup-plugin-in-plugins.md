# BUG-0011 — UP: старый backup-плагин в `BepInEx/plugins` ломает загрузку мода

- **Статус:** FIXED (живая проверка после релиза)
- **Серьёзность:** major
- **Приоритет:** P0
- **Область:** менеджер / установка (`crates/mlx-manager/src/install.rs`)
- **Дата:** 2026-12-17

## Что видно

После обновления мода при запущенной игре следующий запуск игры показывал
английский интерфейс, пустые квадраты вместо флагов и сломанный dropdown
(видны только `Suomi`, `Català`, `עברית`, `Беларуская`), в логе BepInEx:

```text
plugin directory: ...\BepInEx\plugins\.MunchkinMultilang.backup-39060
languages directory not found ... translations disabled
flags: ru.png not found / fonts not found
```

## Причина

`replace_dir_atomic` клал backup-копию старой папки плагина внутрь
`BepInEx/plugins/.MunchkinMultilang.backup-<pid>`. При обновлении во время
запущенной игры старый DLL был занят, `remove_dir_all(backup)` не удалялся
(ошибка игнорировалась), и BepInEx при следующем запуске находил backup-папку
как отдельный плагин и загружал её (без `languages/`, `fonts/`, `flags/`).
Staging-папка также лежала внутри `plugins/`.

## Правка

- `crates/mlx-manager/src/install.rs`: staging и backup перенесены в
  `BepInEx/.MunchkinMultilang.{staging,backup}-<pid>` (вне сканируемой
  `plugins/`).
- Добавлен best-effort `cleanup_plugin_workdirs`: удаляет legacy
  `.MunchkinMultilang.*` из `plugins/` и старые рабочие папки из `BepInEx/`
  при install/uninstall (лечит уже затронутые установки).
- Тесты: `update_cleans_stale_workdirs_and_keeps_backups_out_of_plugins`,
  `replace_dir_atomic_keeps_backup_next_to_staging_outside_plugins`.
- В живом окружении текущая папка
  `BepInEx/plugins/.MunchkinMultilang.backup-39060` удалена, мод перезапущен
  и проверен (флаги/язык/настройки на месте).

## История

- 2026-12-17 — найден при живой E2E-установке (обновление при запущенной игре),
  исправлен.
