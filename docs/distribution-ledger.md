# Distribution ledger

Реестр фактических публикаций дистрибутива. Запись добавляется **только после**
реальной публикации (не после dry-run/staging).

- `tools/release/build_release.mts --publish` дописывает строку автоматически
  после успешных `git tag` / `git push` / `gh release create`.
- Ручные каналы (Nexus, Boosty, Ko-fi, Steam guide) дописываются вручную в том же формате.
- `--dry`, `--plan` и тесты ledger не трогают.
- Не удалять старые строки: история публикаций нужна для отката и takedown-runbook.

| Date (UTC) | Tag | Channel | Files / hashes | Who | Notes |
| ---------- | --- | ------- | -------------- | --- | ----- |
