# Brief for translation batches

Use this brief for each translator subagent. One batch = one PO file in `tmp/batches/<lang>/`
(`tmp/batches/ru/` for Russian, `tmp/batches/be/` for Belarusian, …).

## Inputs

- `tmp/batches/<lang>/<lang>_<batch>.po` — entries copied from `po/template.pot` with empty `msgstr`.
- `docs/translation/glossary.md` — approved terms; do not invent alternatives.
- `docs/translation/style.md` — tone, CAPS, placeholders, humor.
- `docs/translation/plan.md` — batch map and acceptance.

## Output

- Edit only `msgstr` in the assigned batch file. Do not change `msgctxt`, `msgid`, comments, order or entry count.
- Keep `{0}`, `[name]`, `[card]`, `[cardlist]`, `<b>`, `<i>`, `<br>`, `<size=…>`, `\n` exactly as in `msgid` (1:1, same count).
- CAPS card names: Russian CAPS. Brands (`Munchkin`, `Pathfinder` if glossary says so) — unchanged.
- Humor: adapt, do not calque; no bureaucratic Russian; no 18+ (Munchkin is not adult).
- `eula.*` is not in batches; do not add it.
- No machine-only text: read the line and its neighbors; if a line is ambiguous, translate by scene context and note it.

## Quality checklist

- [ ] Every entry has a non-empty `msgstr` (unless the `msgid` is empty/header).
- [ ] No `msgstr == msgid` except brands/names explicitly allowed by the glossary.
- [ ] Placeholders/tags/newlines preserved.
- [ ] No real line breaks inside `msgstr`; only literal `\n`.
- [ ] Glossary terms applied; no synonyms drift.
- [ ] Card names CAPS; UI buttons short enough for the layout.
- [ ] Report ambiguous terms and any line you are unsure about.

## Report template

```text
batch: ru_...
entries: N
translated: N
empty: 0
placeholders/tags: checked
glossary additions: ...
uncertain lines: key — why
```

## Validation

After filling the batch, run (when available):

```bash
cargo run -q -p mlx-cli -- po-qa po/template.pot tmp/batches/<lang>/<batch>.po --present-only --allowlist tests/fixtures/qa-allowlist.txt
```

`--present-only` checks only entries in the batch, so other batches are not reported as missing.
`--allowlist` permits brand/proper-name strings to stay identical.
If `po-qa` is not available yet, do a manual check and report; the merge/QA step will run it.
Do not commit; the orchestrator commits after merge and QA.
