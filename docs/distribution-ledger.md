# Distribution ledger

Реестр фактических публикаций дистрибутива. Запись добавляется **только после**
реальной публикации (не после dry-run/staging).

- `tools/release/build_release.mts --publish` дописывает строку автоматически
  после успешных `git tag` / `git push` / `gh release create`.
- Ручные каналы (Nexus, Boosty, Ko-fi, Steam guide) дописываются вручную в том же формате.
- `--dry`, `--plan` и тесты ledger не трогают.
- Не удалять старые строки: история публикаций нужна для отката и takedown-runbook.

| Date (UTC) | Tag              | Channel         | Files / hashes                                                                                                                                                                                                                                                                                 | Who              | Notes                                                  |
| ---------- | ---------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------ |
| 2026-12-15 | v2026.12.15-1627 | GitHub Releases | main.7z sha256=d41de1005adf69496c64ec32dca0bb95da9aa013bb801e8b5bb613608a723154; MunchkinMultilang-Manager-v2026.12.15-1627.exe sha256=da006eb340e1a9379ca7aaac2ae05ca5057d14b955503fd6822b3fcac049965a; manifest.json sha256=cec2296b1315191d6683950e546f3dfbcf516d66e4a43e00390ef68a120dc84b | DomovikX (owner) | published by tools/release/build_release.mts --publish |
| 2026-12-15 | v2026.12.15-1856 | GitHub Releases | main.7z sha256=be62365ef00b6e5427a1beee0c672b9c4d5be42a950b0c977fd979c22c0669a8; MunchkinMultilang-Manager-v2026.12.15-1856.exe sha256=aeafc408a872a5d411afe76b6c7320190a0c21c0f028ab8fba3c1dedbeba091e; manifest.json sha256=ba76c62f72820a549b837a15ff906d889ad95de09dded82345108a099fd49abe | DomovikX (owner) | published by tools/release/build_release.mts --publish |
| 2026-12-16 | v2026.12.16-0454 | GitHub Releases | main.7z sha256=44f35df800b63060a398a8452642fc18bb36c8bba8da976a7a3c055723f57cb8; MunchkinMultilang-Manager-v2026.12.16-0454.exe sha256=697fc77014004b3565f0b978c766b20f027da8fcba4bd737e3b6d60a826a13a2; manifest.json sha256=f90b5e6c178b3e182d6847d104e7c966ccc0a62106abc8e99f52c7a555cdc071 | DomovikX (owner) | published by tools/release/build_release.mts --publish |
| 2026-12-16 | v2026.12.16-0534 | GitHub Releases | main.7z sha256=54c2641c9edc510b7a33321edd4a3f73192fa3fb0c9ba6168120679eb12a55d4; MunchkinMultilang-Manager-v2026.12.16-0534.exe sha256=46cb862fa29122bf4dd9e5e232784f5ea5a37f364cc8d62783bd179132900d0e; manifest.json sha256=59eb4ca5653f2f01338063361aa8bc4247a0f83415aafa111eeb7e358464a91d | DomovikX (owner) | published by tools/release/build_release.mts --publish |
| 2026-12-17 | v2026.12.17-0515 | GitHub Releases | main.7z sha256=8044bacafb7081cb7033ef434612ee3e73516c07a6d4f858e326e7b67db603b7; MunchkinMultilang-Manager-v2026.12.17-0515.exe sha256=60dfe2879d1a80e3392684e47b72d194b5285db9e2cf8f848693a7bd418ab998; manifest.json sha256=e5b0d726846bdd65ba3b548b3ed435651ffb67a399c5fa9753577088f3f3b720 | DomovikX (owner) | published by tools/release/build_release.mts --publish |
