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
| 2026-12-15 | v2026.12.15-1627 | GitHub Releases | main.7z sha256=d41de1005adf69496c64ec32dca0bb95da9aa013bb801e8b5bb613608a723154; MunchkinMultilang-Manager-v2026.12.15-1627.exe sha256=da006eb340e1a9379ca7aaac2ae05ca5057d14b955503fd6822b3fcac049965a; manifest.json sha256=cec2296b1315191d6683950e546f3dfbcf516d66e4a43e00390ef68a120dc84b | DomovikX (owner) | published by tools/release/build_release.mts --publish |
