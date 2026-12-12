#!/usr/bin/env python3
"""Extract Munchkin Digital localization tables into a dev-only corpus.

This is a development tool, not part of the shipped product.  It reads the
Unity AssetBundle ``Munchkin_Data/StreamingAssets/Localization/win/localization``
and writes the English ``key=value`` table plus statistics/category maps into
``tmp/extract`` (ignored by git).  It never writes into the game directory and
never redistributes game assets.

Python is used only here because UnityPy (a Python package) is the most direct
way to read UnityFS/TextAsset data.  The production pipeline stays TS/Rust.

Usage:
    python tools/extract/extract_localization.py
    python tools/extract/extract_localization.py --game "D:\\Games\\Munchkin Digital"
    MUNCHKIN_DIR="D:\\Games\\Munchkin Digital" python tools/extract/extract_localization.py
    python tools/extract/extract_localization.py --self-check

``--self-check`` prints a JSON report and exits 1 when any expected invariant
changes.  It does not write files.  It exists for QA/CI on a machine that has
the game installed.
"""

from __future__ import annotations

import argparse
import collections
import hashlib
import json
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Iterable

SCHEMA_VERSION = 1
TOOL_NAME = "extract_localization.py"
DEFAULT_GAME_DIR = Path(
    r"C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital"
)
BUNDLE_RELATIVE = Path(
    "Munchkin_Data/StreamingAssets/Localization/win/localization"
)
STEAM_APP_ID = "1722860"
HEADER = "#_=_"

# The bundle contains 15 TextAsset tables.  Keep the order stable for reports.
EXPECTED_LOCALES = (
    "cs_CZ",
    "de_DE",
    "en_US",
    "es_ES",
    "fr_FR",
    "it_IT",
    "ja_JP",
    "ko_KR",
    "pl_PL",
    "pt_PT",
    "ru_RU",
    "tr_TR",
    "uk_UA",
    "zh_CN",
    "zh_TW",
)
LANGUAGE_ORDER = (
    "en_US",
    "ru_RU",
    "de_DE",
    "fr_FR",
    "es_ES",
    "tr_TR",
    "cs_CZ",
    "it_IT",
    "ja_JP",
    "pl_PL",
    "zh_CN",
    "ko_KR",
    "pt_PT",
    "uk_UA",
    "zh_TW",
)

# Documented counts from docs/01-research.md are header-inclusive: the header
# line ``#_=_`` contains ``=`` and was counted as a key once.  The canonical
# numbers below exclude the header.  Both are checked so the old documentation
# stays a useful regression signal without permanently failing CI.
EXPECTED_EN_KEYS_DOCUMENTED = 3132
EXPECTED_EN_NON_EMPTY_DOCUMENTED = 3071
EXPECTED_EN_EMPTY = 61
EXPECTED_EN_KEYS_CANONICAL = 3131
EXPECTED_EN_NON_EMPTY_CANONICAL = 3070
EXPECTED_EN_WORDS_DOCUMENTED = 34612
EXPECTED_EN_CHARS_DOCUMENTED = 194983
EXPECTED_TEXT_ASSETS = 15
EXPECTED_UUID_CARDS = 522
EXPECTED_CARD_SET_COUNTS = {
    "base": 165,
    "unnaturalaxe": 102,
    "clericalerrors": 103,
    "pixelsandpaperpromos": 5,
    "pathfinder": 147,
}
EXPECTED_TRANSLATED = {
    "ru_RU": 273,
    "de_DE": 2918,
    "fr_FR": 2951,
    "es_ES": 2951,
    "tr_TR": 2851,
}
FULL_LOCALES = ("de_DE", "fr_FR", "es_ES", "tr_TR")

# Card keys look like:
#   base.door.<uuid>.name / .text / .badstuff
#   pathfinder.treasure.<uuid>.text
#   base.door.<uuid>.text.new              (variant suffix)
CARD_SET_PREFIXES = (
    "base",
    "unnaturalaxe",
    "clericalerrors",
    "pixelsandpaperpromos",
    "pathfinder",
)
CARD_TYPES = ("door", "treasure")
CARD_KEY_RE = re.compile(
    r"^(?P<set>base|unnaturalaxe|clericalerrors|pixelsandpaperpromos|pathfinder)"
    r"\.(?P<type>door|treasure)\."
    r"(?P<uuid>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-"
    r"[0-9a-fA-F]{4}-[0-9a-fA-F]{12})"
    r"\.(?P<field>.+)$"
)
UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
)
CARD_STANDARD_FIELDS = {"name", "text", "badstuff"}

# Category rules are prefix-based.  A key gets exactly one category; the first
# matching rule wins.  See README.md for the rationale and current counts.
MESSAGE_PREFIXES = (
    "kin",
    "log",
    "prompt",
    "prompts",
    "ai",
    "dialogmessages",
)
TUTORIAL_PREFIXES = ("t1", "t2", "tutorial", "Tutorial")
TERM_PREFIXES = (
    "card",
    "character",
    "deck",
    "dragtarget",
    "equip",
    "monster",
    "name",
    "placement",
    "sell",
    "set",
    "sex",
    "tooltip",
    "trade",
)
OTHER_PREFIXES = ("direbytes", "dwd", "gen", "nsa", "nso")

# A top-level prefix normally has one category.  The only current exception is
# the Pixels & Paper promo store block: card keys are cards, purchase UI is UI.
CATEGORY_PREFIX_OVERRIDES: tuple[tuple[str, str], ...] = (
    ("pixelsandpaperpromos.purchase.", "ui"),
)

CATEGORY_ORDER = (
    "cards",
    "ui",
    "messages",
    "tutorial",
    "rules",
    "terms",
    "eula",
    "other",
)
CATEGORY_PREFIX_GROUPS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("cards", CARD_SET_PREFIXES),
    ("messages", MESSAGE_PREFIXES),
    ("tutorial", TUTORIAL_PREFIXES),
    ("rules", ("rules",)),
    ("eula", ("eula",)),
    ("terms", TERM_PREFIXES),
    ("other", OTHER_PREFIXES),
)

# DLC rules are prefix-based, longest/most-specific first.  Anything that does
# not match is treated as base-game content (including shared UI).
DLC_NAMES = (
    "unnaturalaxe",
    "clericalerrors",
    "pixelsandpaperpromos",
    "pathfinder",
)
DLC_PREFIX_RULES: tuple[tuple[str, str], ...] = (
    ("marketing.pixelspaper.", "pixelsandpaperpromos"),
    ("marketing.clericalerrors.", "clericalerrors"),
    ("marketing.pathfinder.", "pathfinder"),
    ("store.product.unnaturalaxe.", "unnaturalaxe"),
    ("store.product.clericalerrors.", "clericalerrors"),
    ("store.product.pathfinder.", "pathfinder"),
    ("set.name.unnaturalaxe", "unnaturalaxe"),
    ("set.name.clericalerrors", "clericalerrors"),
    ("set.name.pathfinder", "pathfinder"),
    ("kin.set2.", "unnaturalaxe"),
    ("kin.set3.", "clericalerrors"),
    ("kin.path.", "pathfinder"),
    ("kin.pathfinder.", "pathfinder"),
    ("kin.ce.", "clericalerrors"),
    ("kin.pixels.", "pixelsandpaperpromos"),
    ("kin.unnaturalaxe.", "unnaturalaxe"),
    ("kin.tooltip.expansion.set2", "unnaturalaxe"),
    ("kin.tooltip.expansion.set3", "clericalerrors"),
    ("kin.tooltip.expansion.pixelsandpaper", "pixelsandpaperpromos"),
    ("kin.tooltip.expansion.pathfinder", "pathfinder"),
    ("prompt.pathfinder.", "pathfinder"),
    ("rules.monsters.pathfinder.", "pathfinder"),
    ("waitingforplayers.dlcrequired.pathfinder", "pathfinder"),
    ("log.pathfinder.", "pathfinder"),
    ("log.curse.effect.losepathfinder", "pathfinder"),
    ("log.curse.clerical.", "clericalerrors"),
)
DLC_PREFIX_RULES_SORTED = tuple(
    sorted(DLC_PREFIX_RULES, key=lambda item: len(item[0]), reverse=True)
)


class ExtractionError(RuntimeError):
    """Expected, user-facing extraction failure."""


@dataclass
class Row:
    key: str
    value: str
    line: int


@dataclass
class Table:
    name: str
    rows: list[Row]
    header: str | None
    comments: list[dict[str, Any]]
    blank_lines: int
    physical_lines: int
    newlines: dict[str, int]
    anomalies: list[dict[str, Any]]


def emit_json(value: Any) -> None:
    """Write UTF-8 JSON even when the Windows console code page cannot."""
    data = json.dumps(value, ensure_ascii=False, indent=2, sort_keys=False) + "\n"
    sys.stdout.buffer.write(data.encode("utf-8"))
    sys.stdout.buffer.flush()


def emit_text(value: str) -> None:
    sys.stdout.buffer.write(value.encode("utf-8"))
    sys.stdout.buffer.flush()


def write_text_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".part")
    with temporary.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    os.replace(temporary, path)


def write_json_atomic(path: Path, value: Any) -> None:
    write_text_atomic(
        path,
        json.dumps(value, ensure_ascii=False, indent=2, sort_keys=False) + "\n",
    )


def load_unitypy() -> Any:
    try:
        import UnityPy  # type: ignore[import-not-found]
    except Exception as exc:  # pragma: no cover - dependency-specific
        raise ExtractionError(
            "UnityPy is not installed. Install it with: pip install UnityPy"
        ) from exc
    return UnityPy


def extract_bundle(bundle: Path) -> dict[str, str]:
    if not bundle.is_file():
        raise ExtractionError(f"localization bundle not found: {bundle}")

    unitypy = load_unitypy()
    try:
        environment = unitypy.Environment(str(bundle))
    except Exception:
        # Older UnityPy releases only expose load().  Keep the fallback so the
        # tool does not silently depend on one API generation.
        environment = unitypy.load(str(bundle))

    tables: dict[str, str] = {}
    for obj in environment.objects:
        type_name = getattr(getattr(obj, "type", None), "name", None)
        if type_name is None:
            type_name = str(getattr(obj, "type", ""))
        if type_name != "TextAsset":
            continue

        data = obj.read()
        name = getattr(data, "m_Name", None)
        if name is None:
            name = getattr(data, "name", None)
        text = getattr(data, "m_Script", None)
        if text is None:
            text = getattr(data, "text", None)
        if isinstance(text, (bytes, bytearray)):
            text = bytes(text).decode("utf-8")
        if not name or text is None:
            continue
        tables[str(name)] = str(text)

    if not tables:
        raise ExtractionError(f"no TextAsset tables found in bundle: {bundle}")
    return tables


def parse_table(name: str, text: str) -> Table:
    crlf = text.count("\r\n")
    lf = text.count("\n")
    bare_cr = text.count("\r") - crlf
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")

    lines = normalized.split("\n")
    if lines and lines[-1] == "":
        lines.pop()

    header: str | None = None
    comments: list[dict[str, Any]] = []
    rows: list[Row] = []
    blank_lines = 0
    anomalies: list[dict[str, Any]] = []

    for line_number, raw_line in enumerate(lines, 1):
        line = raw_line.lstrip("\ufeff") if line_number == 1 else raw_line
        if not line.strip():
            blank_lines += 1
            continue
        if line.startswith("#"):
            comments.append({"line": line_number, "text": line})
            if line == HEADER:
                header = line
            continue
        if "=" in line:
            key, value = line.split("=", 1)
            rows.append(Row(key=key, value=value, line=line_number))
            continue

        # A line without "=" immediately after a row is a real newline inside
        # the previous value (found in fr_FR).  Preserve it and record it.
        if rows and rows[-1].line == line_number - 1:
            previous = rows[-1]
            previous.value += "\n" + line
            anomalies.append(
                {
                    "type": "value_continuation",
                    "line": line_number,
                    "key": previous.key,
                    "text": line,
                }
            )
        else:
            anomalies.append(
                {
                    "type": "line_without_equals",
                    "line": line_number,
                    "text": line,
                }
            )

    return Table(
        name=name,
        rows=rows,
        header=header,
        comments=comments,
        blank_lines=blank_lines,
        physical_lines=len(lines),
        newlines={"lf": lf, "crlf": crlf, "bareCr": bare_cr},
        anomalies=anomalies,
    )


def rows_to_mapping(rows: Iterable[Row]) -> tuple[dict[str, str], list[str]]:
    mapping: dict[str, str] = {}
    duplicates: list[str] = []
    for row in rows:
        if row.key in mapping:
            duplicates.append(row.key)
        mapping[row.key] = row.value
    return mapping, duplicates


def summarize_rows(rows: Iterable[Row]) -> dict[str, int]:
    keys = 0
    non_empty = 0
    words = 0
    chars = 0
    for row in rows:
        keys += 1
        if row.value.strip():
            non_empty += 1
            words += len(row.value.split())
            chars += len(row.value)
    return {
        "keys": keys,
        "nonEmpty": non_empty,
        "empty": keys - non_empty,
        "words": words,
        "chars": chars,
    }


def group_rows(
    rows: Iterable[Row], key_function: Callable[[Row], str]
) -> dict[str, dict[str, int]]:
    groups: dict[str, list[Row]] = collections.defaultdict(list)
    for row in rows:
        groups[key_function(row)].append(row)
    result = {name: summarize_rows(group) for name, group in groups.items()}
    return dict(
        sorted(result.items(), key=lambda item: (-item[1]["keys"], item[0]))
    )


def classify_category(key: str) -> str:
    parts = key.split(".")
    first = parts[0]
    if first in CARD_SET_PREFIXES:
        if len(parts) > 1 and parts[1] in CARD_TYPES:
            return "cards"
        # The only current case is pixelsandpaperpromos.purchase.* (store UI).
        return "ui"
    if first in MESSAGE_PREFIXES:
        return "messages"
    if first in TUTORIAL_PREFIXES:
        return "tutorial"
    if first == "rules":
        return "rules"
    if first == "eula":
        return "eula"
    if first in TERM_PREFIXES:
        return "terms"
    if first in OTHER_PREFIXES:
        return "other"
    return "ui"


def classify_dlc(key: str) -> str:
    for prefix, dlc in DLC_PREFIX_RULES_SORTED:
        if key.startswith(prefix):
            return dlc
    first = key.split(".", 1)[0]
    if first in DLC_NAMES:
        return first
    return "base"


def extract_card_uuids(keys: Iterable[str]) -> dict[str, Any]:
    uuids: set[str] = set()
    by_set: dict[str, set[str]] = collections.defaultdict(set)
    by_type: dict[str, set[str]] = collections.defaultdict(set)
    field_counts: collections.Counter[str] = collections.Counter()
    variant_keys: list[str] = []
    uuid_sets: dict[str, str] = {}
    conflicting_uuids: list[str] = []

    for key in keys:
        match = CARD_KEY_RE.match(key)
        if not match:
            continue
        card_set = match.group("set")
        card_type = match.group("type")
        uuid = match.group("uuid")
        field = match.group("field")
        uuids.add(uuid)
        by_set[card_set].add(uuid)
        by_type[card_type].add(uuid)
        field_counts[field] += 1
        if field not in CARD_STANDARD_FIELDS:
            variant_keys.append(key)
        if uuid in uuid_sets and uuid_sets[uuid] != card_set:
            conflicting_uuids.append(uuid)
        else:
            uuid_sets[uuid] = card_set

    return {
        "uuidCards": len(uuids),
        "uuidKeys": sum(field_counts.values()),
        "uniqueUuids": len(uuids),
        "uuidFormatOk": all(UUID_RE.match(uuid) for uuid in uuids),
        "conflictingUuids": sorted(set(conflicting_uuids)),
        "bySet": {
            name: {"uuidCards": len(by_set.get(name, set()))}
            for name in CARD_SET_PREFIXES
        },
        "byType": {
            name: {"uuidCards": len(by_type.get(name, set()))}
            for name in CARD_TYPES
        },
        "fieldCounts": dict(sorted(field_counts.items())),
        "variantKeys": variant_keys,
    }


def read_buildid(game_dir: Path) -> str | None:
    appmanifest = game_dir.parent.parent / f"appmanifest_{STEAM_APP_ID}.acf"
    try:
        text = appmanifest.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
    match = re.search(r'"buildid"\s+"(\d+)"', text)
    return match.group(1) if match else None


def source_info(
    game_dir: Path, bundle: Path, unitypy_version: str
) -> dict[str, Any]:
    digest = hashlib.sha256()
    with bundle.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return {
        "tool": TOOL_NAME,
        "schemaVersion": SCHEMA_VERSION,
        "gameDir": str(game_dir),
        "bundle": str(bundle),
        "bundleSize": bundle.stat().st_size,
        "bundleSha256": digest.hexdigest(),
        "buildid": read_buildid(game_dir),
        "unityPyVersion": unitypy_version,
    }


def build_language_stats(
    tables: dict[str, str], en_mapping: dict[str, str], en_uuids: set[str]
) -> dict[str, Any]:
    en_non_empty_keys = {
        key for key, value in en_mapping.items() if value.strip()
    }
    report: dict[str, Any] = {}
    ordered_names = [
        name for name in LANGUAGE_ORDER if name in tables
    ] + sorted(name for name in tables if name not in LANGUAGE_ORDER)

    for name in ordered_names:
        parsed = parse_table(name, tables[name])
        mapping, duplicate_keys = rows_to_mapping(parsed.rows)
        non_empty = sum(1 for value in mapping.values() if value.strip())
        missing_keys = sum(
            1 for key in en_non_empty_keys if key not in mapping
        )
        extra_keys = sum(1 for key in mapping if key not in en_mapping)
        translated = sum(
            1
            for key, value in mapping.items()
            if key in en_mapping
            and value.strip()
            and value != en_mapping[key]
        )
        same_as_en = sum(
            1
            for key, value in mapping.items()
            if key in en_mapping
            and value.strip()
            and value == en_mapping[key]
        )
        card_uuids = {
            match.group("uuid")
            for key in mapping
            if (match := CARD_KEY_RE.match(key))
        }
        real_newlines = [
            {
                "line": row.line,
                "key": row.key,
                "valuePreview": row.value[:120],
            }
            for row in parsed.rows
            if "\n" in row.value or "\r" in row.value
        ]
        report[name] = {
            "present": True,
            "isSource": name == "en_US",
            "keys": len(mapping),
            "rawKeys": len(parsed.rows),
            "duplicateKeys": len(duplicate_keys),
            "nonEmpty": non_empty,
            "empty": len(mapping) - non_empty,
            "missingKeys": missing_keys,
            "extraKeys": extra_keys,
            "translatedVsEn": translated,
            "sameAsEn": same_as_en,
            "coverage": round(translated / len(en_non_empty_keys), 4)
            if en_non_empty_keys
            else 0.0,
            "cardUuids": len(card_uuids),
            "cardUuidsMatchEn": card_uuids == en_uuids
            if name in FULL_LOCALES
            else None,
            "header": parsed.header,
            "newlines": parsed.newlines,
            "anomalies": parsed.anomalies,
            "realNewlineValues": real_newlines,
        }

    for name in EXPECTED_LOCALES:
        if name not in report:
            report[name] = {"present": False}

    return report


def check(
    checks: list[dict[str, Any]],
    check_id: str,
    expected: Any,
    actual: Any,
    note: str | None = None,
) -> None:
    item: dict[str, Any] = {
        "id": check_id,
        "expected": expected,
        "actual": actual,
        "ok": actual == expected,
    }
    if note:
        item["note"] = note
    checks.append(item)


def build_report(
    tables: dict[str, str], source: dict[str, Any]
) -> dict[str, Any]:
    if "en_US" not in tables:
        raise ExtractionError("en_US TextAsset not found in bundle")

    en_table = parse_table("en_US", tables["en_US"])
    en_mapping, en_duplicate_keys = rows_to_mapping(en_table.rows)
    en_summary = summarize_rows(en_table.rows)
    en_uuids = {
        match.group("uuid")
        for key in en_mapping
        if (match := CARD_KEY_RE.match(key))
    }

    en_non_empty = sum(1 for value in en_mapping.values() if value.strip())
    header_value = HEADER.split("=", 1)[1] if en_table.header == HEADER else ""
    header_inclusive = {
        "keys": en_summary["keys"] + (1 if en_table.header else 0),
        "nonEmpty": en_non_empty + (1 if header_value.strip() else 0),
        "empty": en_summary["empty"],
        "words": en_summary["words"]
        + (len(header_value.split()) if header_value.strip() else 0),
        "chars": en_summary["chars"] + len(header_value),
    }

    exact_duplicates = [
        key
        for key, count in collections.Counter(
            row.key for row in en_table.rows
        ).items()
        if count > 1
    ]
    trim_groups: list[dict[str, Any]] = []
    for trimmed, count in collections.Counter(
        row.key.strip() for row in en_table.rows
    ).items():
        if count <= 1:
            continue
        variants = [row for row in en_table.rows if row.key.strip() == trimmed]
        trim_groups.append(
            {
                "key": trimmed,
                "count": count,
                "rawKeys": [row.key for row in variants],
                "identicalValues": len({row.value for row in variants}) == 1,
            }
        )

    edge_whitespace_keys = [
        {"key": row.key, "line": row.line, "value": row.value}
        for row in en_table.rows
        if row.key != row.key.strip()
    ]
    internal_whitespace_keys = [
        {"key": row.key, "line": row.line}
        for row in en_table.rows
        if any(char.isspace() for char in row.key.strip())
    ]
    real_newline_values_en = [
        {"key": row.key, "line": row.line, "valuePreview": row.value[:120]}
        for row in en_table.rows
        if "\n" in row.value or "\r" in row.value
    ]

    cards = extract_card_uuids(en_mapping.keys())
    languages = build_language_stats(tables, en_mapping, en_uuids)

    by_category = group_rows(en_table.rows, lambda row: classify_category(row.key))
    by_dlc = group_rows(en_table.rows, lambda row: classify_dlc(row.key))
    by_prefix = group_rows(en_table.rows, lambda row: row.key.split(".", 1)[0])
    by_prefix2 = group_rows(
        en_table.rows,
        lambda row: ".".join(row.key.split(".")[:2]),
    )

    category_rules = build_rule_file(en_table.rows)
    category_rule_mismatches = verify_category_rules(
        en_table.rows, category_rules
    )

    # Keys that are tagged base but clearly carry a DLC name.  This is a
    # review aid: the mapping is prefix-based, so shared message prefixes stay
    # base unless an explicit rule above says otherwise.
    dlc_hints = ("pathfinder", "unnaturalaxe", "clerical", "pixel")
    dlc_mentions_in_base = [
        {"key": row.key, "hint": next(hint for hint in dlc_hints if hint in row.key.lower())}
        for row in en_table.rows
        if classify_dlc(row.key) == "base"
        and any(hint in row.key.lower() for hint in dlc_hints)
    ]

    checks: list[dict[str, Any]] = []
    check(checks, "text_assets", EXPECTED_TEXT_ASSETS, len(tables))
    check(
        checks,
        "locale_names",
        sorted(EXPECTED_LOCALES),
        sorted(tables),
    )
    check(
        checks,
        "en_keys_documented_header_inclusive",
        EXPECTED_EN_KEYS_DOCUMENTED,
        header_inclusive["keys"],
        note="docs/01-research.md counts #_=_ as a key",
    )
    check(
        checks,
        "en_non_empty_documented_header_inclusive",
        EXPECTED_EN_NON_EMPTY_DOCUMENTED,
        header_inclusive["nonEmpty"],
        note="docs/01-research.md counts #_=_ as a key",
    )
    check(
        checks,
        "en_keys_canonical",
        EXPECTED_EN_KEYS_CANONICAL,
        en_summary["keys"],
        note="header excluded; canonical key count",
    )
    check(
        checks,
        "en_non_empty_canonical",
        EXPECTED_EN_NON_EMPTY_CANONICAL,
        en_summary["nonEmpty"],
        note="header excluded; canonical non-empty count",
    )
    check(checks, "en_empty", EXPECTED_EN_EMPTY, en_summary["empty"])
    check(
        checks,
        "en_words_documented_header_inclusive",
        EXPECTED_EN_WORDS_DOCUMENTED,
        header_inclusive["words"],
    )
    check(
        checks,
        "en_chars_documented_header_inclusive",
        EXPECTED_EN_CHARS_DOCUMENTED,
        header_inclusive["chars"],
    )
    check(
        checks,
        "header_line",
        HEADER,
        en_table.header,
    )
    check(
        checks,
        "header_not_counted_as_key",
        True,
        en_table.header == HEADER
        and HEADER not in en_mapping
        and en_summary["keys"] == header_inclusive["keys"] - 1,
        note="canonical keys exclude the #_=_ header",
    )
    check(
        checks,
        "duplicate_keys_exact",
        0,
        len(exact_duplicates),
    )
    check(
        checks,
        "trim_collisions_with_conflicting_values",
        0,
        sum(1 for group in trim_groups if not group["identicalValues"]),
        note="trailing-space keys are reported but identical-value collisions are tolerated",
    )
    check(
        checks,
        "real_newline_values_in_en",
        0,
        len(real_newline_values_en),
    )
    check(checks, "uuid_cards", EXPECTED_UUID_CARDS, cards["uuidCards"])
    check(checks, "uuid_format_ok", True, cards["uuidFormatOk"])
    check(
        checks,
        "uuid_unique",
        True,
        cards["uniqueUuids"] == cards["uuidCards"],
    )
    check(
        checks,
        "uuid_no_set_conflicts",
        0,
        len(cards["conflictingUuids"]),
    )
    for card_set, expected in EXPECTED_CARD_SET_COUNTS.items():
        check(
            checks,
            f"card_set_{card_set}",
            expected,
            cards["bySet"][card_set]["uuidCards"],
        )
    check(
        checks,
        "uuid_sets_stable_across_full_locales",
        True,
        all(
            languages[locale].get("cardUuidsMatchEn") is True
            for locale in FULL_LOCALES
        ),
        note="de_DE/fr_FR/es_ES/tr_TR must contain the same card UUID set as en_US",
    )
    for locale, expected in EXPECTED_TRANSLATED.items():
        check(
            checks,
            f"{locale}_translated",
            expected,
            languages[locale]["translatedVsEn"],
        )
    for locale in FULL_LOCALES:
        check(
            checks,
            f"{locale}_coverage_at_least_90pct",
            True,
            languages[locale]["coverage"] >= 0.9,
            note="translatedVsEn / en_US non-empty",
        )
    check(
        checks,
        "category_rules_reproduce_map",
        True,
        not category_rule_mismatches,
        note=(
            f"{len(category_rules)} rules; "
            f"{len(category_rule_mismatches)} mismatches"
            + (
                f"; first={category_rule_mismatches[0]['key']}"
                if category_rule_mismatches
                else ""
            )
        ),
    )

    checks_ok = all(item["ok"] for item in checks)
    failed = [item["id"] for item in checks if not item["ok"]]

    stats = {
        "schemaVersion": SCHEMA_VERSION,
        "tool": TOOL_NAME,
        "source": source,
        "en_US": {
            "keys": en_summary["keys"],
            "nonEmpty": en_summary["nonEmpty"],
            "empty": en_summary["empty"],
            "words": en_summary["words"],
            "chars": en_summary["chars"],
            "headerInclusive": header_inclusive,
            "header": en_table.header,
            "physicalLines": en_table.physical_lines,
            "blankLines": en_table.blank_lines,
            "commentLines": len(en_table.comments),
            "duplicates": {
                "exact": {
                    "count": len(exact_duplicates),
                    "keys": exact_duplicates,
                },
                "afterTrim": {
                    "count": len(trim_groups),
                    "groups": trim_groups,
                },
            },
            "anomalies": {
                "edgeWhitespaceKeys": edge_whitespace_keys,
                "internalWhitespaceKeys": internal_whitespace_keys,
                "realNewlineValues": real_newline_values_en,
                "newlines": en_table.newlines,
            },
        },
        "byPrefix": by_prefix,
        "byPrefix2": by_prefix2,
        "byDlc": by_dlc,
        "byCategory": by_category,
        "categoryRules": {
            "count": len(category_rules),
            "exactKeys": sum(1 for rule in category_rules if "key" in rule),
            "prefixes": sum(1 for rule in category_rules if "prefix" in rule),
            "reproducesMap": not category_rule_mismatches,
            "mismatches": category_rule_mismatches[:20],
        },
        "cards": cards,
        "languages": languages,
        "checks": {
            "ok": checks_ok,
            "failed": failed,
            "all": checks,
        },
        "anomalies": {
            "edgeWhitespaceKeys": edge_whitespace_keys,
            "internalWhitespaceKeys": internal_whitespace_keys,
            "trimCollisions": trim_groups,
            "realNewlineValues": {
                name: item["realNewlineValues"]
                for name, item in languages.items()
                if item.get("realNewlineValues")
            },
            "dlcTaggedBaseButMentionsDlc": dlc_mentions_in_base,
            "mixedLineEndings": {
                name: item["newlines"]
                for name, item in languages.items()
                if item.get("newlines", {}).get("crlf", 0) > 0
            },
        },
    }
    return stats


def build_categories(rows: Iterable[Row]) -> dict[str, Any]:
    rows = list(rows)
    categories = {row.key: classify_category(row.key) for row in rows}
    dlc = {row.key: classify_dlc(row.key) for row in rows}
    category_counts = collections.Counter(categories.values())
    dlc_counts = collections.Counter(dlc.values())

    category_rules: list[dict[str, Any]] = [
        {
            "category": "cards",
            "match": "<one of CARD_SET_PREFIXES>.(door|treasure).<uuid>.<field>",
            "setPrefixes": list(CARD_SET_PREFIXES),
        },
        {
            "category": "messages",
            "prefixes": list(MESSAGE_PREFIXES),
        },
        {
            "category": "tutorial",
            "prefixes": list(TUTORIAL_PREFIXES),
        },
        {"category": "rules", "prefixes": ["rules"]},
        {"category": "eula", "prefixes": ["eula"]},
        {"category": "terms", "prefixes": list(TERM_PREFIXES)},
        {"category": "other", "prefixes": list(OTHER_PREFIXES)},
        {
            "category": "ui",
            "match": "any remaining prefix (including pixelsandpaperpromos.purchase.*)",
        },
    ]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "source": "en_US",
        "rules": {
            "categories": list(CATEGORY_ORDER),
            "categoryRules": category_rules,
            "dlcRules": [
                {"prefix": prefix, "dlc": target}
                for prefix, target in DLC_PREFIX_RULES_SORTED
            ],
            "dlcFallback": "base",
        },
        "categories": categories,
        "dlc": dlc,
        "summary": {
            "keys": len(rows),
            "byCategory": {
                name: category_counts.get(name, 0) for name in CATEGORY_ORDER
            },
            "byDlc": {
                name: dlc_counts.get(name, 0)
                for name in ("base", *DLC_NAMES)
            },
        },
    }


def rule_sort_key(rule: dict[str, Any]) -> tuple[int, int, str]:
    """Exact-key rules first, then longer prefixes, then lexical order."""
    text = rule.get("key") or rule.get("prefix") or ""
    return (0 if "key" in rule else 1, -len(text), text)


def build_rule_file(rows: Iterable[Row]) -> list[dict[str, Any]]:
    """Build the compact rule table consumed by ``mlx-cli pot --categories``.

    Output shape: ``{"rules": [{"prefix"|"key", "category", "dlc"}, ...]}``.
    Match order: exact ``key`` first, then the longest matching ``prefix``.
    The list is emitted in that order as well, so a simple first-match consumer
    gets the same result.
    """
    rows = list(rows)
    rules: list[dict[str, Any]] = []
    covered_prefixes: set[str] = set()

    for category, prefixes in CATEGORY_PREFIX_GROUPS:
        for prefix in prefixes:
            rules.append(
                {
                    "prefix": prefix + ".",
                    "category": category,
                    "dlc": prefix if prefix in DLC_NAMES else "base",
                }
            )
            covered_prefixes.add(prefix)

    # Every remaining top-level prefix is UI unless a more specific rule below
    # overrides it.  Listing them explicitly keeps the rule file self-contained
    # and lets QA see a new unknown prefix instead of silently defaulting.
    top_level_prefixes = sorted(
        {row.key.split(".", 1)[0] for row in rows}
    )
    for prefix in top_level_prefixes:
        if prefix in covered_prefixes:
            continue
        probe = prefix + ".x"
        rules.append(
            {
                "prefix": prefix + ".",
                "category": classify_category(probe),
                "dlc": classify_dlc(probe),
            }
        )

    # Category exceptions inside a top-level prefix (currently only the
    # Pixels & Paper purchase block, which is UI rather than a card).
    for prefix, category in CATEGORY_PREFIX_OVERRIDES:
        rules.append(
            {
                "prefix": prefix,
                "category": category,
                "dlc": classify_dlc(prefix + "x"),
            }
        )

    # DLC overrides.  A rule ending in "." is a prefix; otherwise it is an
    # exact key (used for one-off keys such as set.name.* and tooltip labels).
    for prefix, dlc in DLC_PREFIX_RULES:
        if prefix.endswith("."):
            rules.append(
                {
                    "prefix": prefix,
                    "category": classify_category(prefix + "x"),
                    "dlc": dlc,
                }
            )
        else:
            rules.append(
                {
                    "key": prefix,
                    "category": classify_category(prefix),
                    "dlc": dlc,
                }
            )

    # Deduplicate identical rules, preserving the first occurrence.
    unique: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    for rule in rules:
        kind = "key" if "key" in rule else "prefix"
        text = rule[kind]
        unique[(kind, text, rule["category"], rule["dlc"])] = rule
    rules = sorted(unique.values(), key=rule_sort_key)
    return rules


def verify_category_rules(
    rows: Iterable[Row], rules: Iterable[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Return keys whose map category/dlc is not reproduced by the rule file."""
    exact_rules = {
        rule["key"]: rule for rule in rules if "key" in rule
    }
    prefix_rules = sorted(
        (rule for rule in rules if "prefix" in rule),
        key=lambda rule: -len(rule["prefix"]),
    )

    mismatches: list[dict[str, Any]] = []
    for row in rows:
        matched = exact_rules.get(row.key)
        if matched is None:
            for rule in prefix_rules:
                if row.key.startswith(rule["prefix"]):
                    matched = rule
                    break
        expected_category = classify_category(row.key)
        expected_dlc = classify_dlc(row.key)
        if matched is None or (
            matched["category"] != expected_category
            or matched["dlc"] != expected_dlc
        ):
            mismatches.append(
                {
                    "key": row.key,
                    "expected": {
                        "category": expected_category,
                        "dlc": expected_dlc,
                    },
                    "actual": None
                    if matched is None
                    else {
                        "match": matched.get("key") or matched.get("prefix"),
                        "category": matched["category"],
                        "dlc": matched["dlc"],
                    },
                }
            )
    return mismatches


def render_en_table(table: Table) -> str:
    lines: list[str] = []
    if table.header:
        lines.append(table.header)
    for row in table.rows:
        lines.append(f"{row.key}={row.value}")
    return "\n".join(lines) + "\n"


def print_summary(stats: dict[str, Any], out_dir: Path) -> None:
    en = stats["en_US"]
    languages = stats["languages"]
    cards = stats["cards"]
    lines = [
        f"bundle: {stats['source']['bundle']}",
        f"buildid: {stats['source']['buildid']}",
        f"tables: {len(stats['languages'])}",
        (
            "en_US: "
            f"keys={en['keys']} nonEmpty={en['nonEmpty']} empty={en['empty']} "
            f"words={en['words']} chars={en['chars']}"
        ),
        (
            "header-inclusive: "
            f"keys={en['headerInclusive']['keys']} "
            f"nonEmpty={en['headerInclusive']['nonEmpty']} "
            f"words={en['headerInclusive']['words']} "
            f"chars={en['headerInclusive']['chars']}"
        ),
    ]
    for locale in ("ru_RU", "de_DE", "fr_FR", "es_ES", "tr_TR"):
        item = languages[locale]
        lines.append(
            f"{locale}: translated={item['translatedVsEn']} "
            f"nonEmpty={item['nonEmpty']} coverage={item['coverage']:.2%}"
        )
    lines.append(
        f"cards: uuidCards={cards['uuidCards']} "
        f"variantKeys={len(cards['variantKeys'])}"
    )
    rules = stats["categoryRules"]
    lines.append(
        f"category rules: count={rules['count']} "
        f"exactKeys={rules['exactKeys']} prefixes={rules['prefixes']} "
        f"reproducesMap={rules['reproducesMap']}"
    )
    lines.append(f"wrote: {out_dir}")
    checks = stats["checks"]
    if not checks["ok"]:
        lines.append(
            "warning: expected counts changed: " + ", ".join(checks["failed"])
        )
    emit_text("\n".join(lines) + "\n")


def run(args: argparse.Namespace) -> int:
    game_dir = Path(
        args.game or os.environ.get("MUNCHKIN_DIR") or DEFAULT_GAME_DIR
    ).expanduser()
    bundle = (
        Path(args.bundle).expanduser()
        if args.bundle
        else game_dir / BUNDLE_RELATIVE
    )
    out_dir = (
        Path(args.out).expanduser()
        if args.out
        else Path(__file__).resolve().parents[2] / "tmp" / "extract"
    )

    unitypy = load_unitypy()
    unitypy_version = getattr(unitypy, "__version__", "unknown")
    tables = extract_bundle(bundle)
    source = source_info(game_dir, bundle, unitypy_version)
    stats = build_report(tables, source)

    if args.self_check:
        self_check = {
            "schemaVersion": SCHEMA_VERSION,
            "tool": TOOL_NAME,
            "ok": stats["checks"]["ok"],
            "source": source,
            "checks": stats["checks"]["all"],
            "failed": stats["checks"]["failed"],
            "summary": {
                "en_US": stats["en_US"],
                "languages": {
                    name: {
                        "translatedVsEn": item.get("translatedVsEn"),
                        "nonEmpty": item.get("nonEmpty"),
                        "coverage": item.get("coverage"),
                    }
                    for name, item in stats["languages"].items()
                    if name in ("ru_RU", *FULL_LOCALES)
                },
                "cards": stats["cards"],
                "categoryRules": stats["categoryRules"],
            },
            "anomalies": stats["anomalies"],
        }
        emit_json(self_check)
        return 0 if self_check["ok"] else 1

    en_table = parse_table("en_US", tables["en_US"])
    categories = build_categories(en_table.rows)
    out_dir.mkdir(parents=True, exist_ok=True)
    write_text_atomic(out_dir / "en_US.txt", render_en_table(en_table))
    write_text_atomic(
        out_dir / "keys.txt",
        "\n".join(row.key for row in en_table.rows) + "\n",
    )
    write_json_atomic(out_dir / "stats.json", stats)
    write_json_atomic(out_dir / "categories.json", categories)
    write_json_atomic(
        out_dir / "categories.rules.json",
        {"rules": build_rule_file(en_table.rows)},
    )
    print_summary(stats, out_dir)
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Extract the Munchkin Digital localization TextAssets into a "
            "dev-only key=value corpus (tmp/extract)."
        )
    )
    parser.add_argument(
        "--game",
        help=(
            "Game root directory. Default: MUNCHKIN_DIR environment variable "
            f"or {DEFAULT_GAME_DIR}"
        ),
    )
    parser.add_argument(
        "--bundle",
        help="Direct path to the localization AssetBundle (overrides --game).",
    )
    parser.add_argument(
        "--out",
        help="Output directory (default: <repo>/tmp/extract).",
    )
    parser.add_argument(
        "--self-check",
        action="store_true",
        help=(
            "Validate expected counts, key invariants and locale coverage; "
            "print JSON and exit 1 on mismatch. Writes no files."
        ),
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        return run(args)
    except ExtractionError as exc:
        if args.self_check:
            emit_json(
                {
                    "schemaVersion": SCHEMA_VERSION,
                    "tool": TOOL_NAME,
                    "ok": False,
                    "error": str(exc),
                }
            )
        else:
            emit_text(f"error: {exc}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
