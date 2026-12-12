#!/usr/bin/env python3
"""Check Unicode glyph coverage of TTF/OTF fonts (dev-only tool).

The tool answers one question: does this font contain every character needed
by a language (or by an arbitrary string / codepoint list)?

It never modifies fonts and is not shipped with the mod. Use it on fonts
extracted from the game (analysis only) or on OFL fonts that are candidates
for the fallback chain.

Examples
--------
    python tools/fonts/check_glyphs.py font.ttf --lang ru
    python tools/fonts/check_glyphs.py fonts_dir/ --lang ru,pl,cs,tr
    python tools/fonts/check_glyphs.py font.ttf --text "«»—…№"
    python tools/fonts/check_glyphs.py font.ttf --text-file sample_ru.txt
    python tools/fonts/check_glyphs.py font.ttf --cps "U+0400-04FF,U+2116"

Exit codes: 0 = all requested characters are covered, 1 = missing glyphs,
2 = bad input / font could not be read.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

try:
    from fontTools.ttLib import TTFont
except ImportError:  # pragma: no cover - depends on developer machine
    sys.stderr.write(
        "fontTools is required: python -m pip install fonttools\n"
    )
    raise SystemExit(2)

FONT_SUFFIXES = {".ttf", ".otf", ".ttc", ".otc"}

# Alphabets that must render for a full translation. Uppercase and lowercase
# are both listed on purpose: a font can have one case but not the other.
# Punctuation is checked separately via --text, so the language report stays
# focused on letters/diacritics.
LANG_PRESETS: dict[str, str] = {
    "ru": "абвгдеёжзийклмнопрстуфхцчшщъыьэюя"
    "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ",
    "uk": "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
    "АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ",
    "pl": "ąćęłńóśźżĄĆĘŁŃÓŚŹŻ",
    "cs": "áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ",
    "sk": "áäčďéíĺľňóôŕšťúýžÁÄČĎÉÍĹĽŇÓÔŔŠŤÚÝŽ",
    "tr": "çğıİöşüÇĞIÖŞÜ",
    "de": "äöüßÄÖÜ",
    "fr": "àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ",
    "es": "áéíóúüñ¿¡ÁÉÍÓÚÜÑ",
    "it": "àèéìíîòóùúÀÈÉÌÍÎÒÓÙÚ",
    "pt": "áâãàçéêíóôõúüÁÂÃÀÇÉÊÍÓÔÕÚÜ",
    "ja": "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ"
    "まみむめもやゆよらりるれろわをん"
    "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ"
    "マミムメモヤユヨラリルレロワヲン"
    "漢字日本語",
    "zh": "的一是不了人我在有他这为之大来以个中上们到说国和地也子时道出而要于就下得可"
    "你年生自会那后能对着事其里所去行过家十用发天如然作方成者多日都三小军二无同么"
    "经法当起与好看学进种将还分此心前面又定见只主没公从",
    "ko": "가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오"
    "조초코토포호구누두루무부수우주추쿠투푸후기니디리미비시이지치키티피히한국어",
}

# Order used for "all languages" output: project language priority first,
# then the rest that are still relevant to the game.
LANG_ORDER = [
    "ru",
    "pl",
    "cs",
    "tr",
    "ja",
    "zh",
    "ko",
    "de",
    "fr",
    "es",
    "it",
    "pt",
    "uk",
    "sk",
]


def eprint(*args: object) -> None:
    print(*args, file=sys.stderr)


def collect_fonts(paths: list[str]) -> list[Path]:
    fonts: list[Path] = []
    for raw in paths:
        p = Path(raw)
        if p.is_dir():
            fonts.extend(
                sorted(
                    child
                    for child in p.iterdir()
                    if child.is_file() and child.suffix.lower() in FONT_SUFFIXES
                )
            )
        elif p.is_file():
            fonts.append(p)
        else:
            eprint(f"not a file or directory: {p}")
            raise SystemExit(2)
    # Stable de-duplication if the same file is passed twice.
    seen: set[str] = set()
    unique: list[Path] = []
    for f in fonts:
        key = str(f.resolve()).lower()
        if key not in seen:
            seen.add(key)
            unique.append(f)
    return unique


def load_font(path: Path, ttc_index: int) -> TTFont:
    return TTFont(str(path), fontNumber=ttc_index, lazy=True)


def font_names(font: TTFont) -> tuple[str, str]:
    """Return (family, subfamily) if the name table is readable."""
    try:
        name = font["name"]
        family = name.getDebugName(1) or name.getDebugName(4) or "?"
        subfamily = name.getDebugName(2) or ""
        return family or "?", subfamily or ""
    except Exception:
        return "?", ""


def font_cmap(font: TTFont) -> set[int]:
    chars: set[int] = set()
    cmap = font["cmap"]
    for table in cmap.tables:
        if table.isUnicode():
            chars.update(table.cmap.keys())
    return chars


def parse_cps(spec: str) -> set[int]:
    """Parse 'U+0400-04FF,U+2116' into a set of codepoints."""
    result: set[int] = set()
    for part in re.split(r"[\s,;]+", spec.strip()):
        if not part:
            continue
        m = re.fullmatch(r"[Uu]\+([0-9A-Fa-f]{2,6})(?:-[Uu]?\+?([0-9A-Fa-f]{2,6}))?", part)
        if not m:
            raise ValueError(f"bad codepoint token: {part!r} (expected U+XXXX or U+XXXX-YYYY)")
        start = int(m.group(1), 16)
        end = int(m.group(2), 16) if m.group(2) else start
        if start > end:
            start, end = end, start
        if end > 0x10FFFF:
            raise ValueError(f"codepoint out of range: U+{end:X}")
        result.update(range(start, end + 1))
    return result


def collect_requested(args: argparse.Namespace) -> dict[str, str]:
    """Build label -> characters map from --lang / --text / --text-file / --cps."""
    requested: dict[str, str] = {}

    if args.lang:
        langs = [x.strip() for x in args.lang.split(",") if x.strip()]
    elif not args.text and not args.text_file and not args.cps:
        langs = LANG_ORDER[:]
    else:
        langs = []

    unknown = [x for x in langs if x not in LANG_PRESETS]
    if unknown:
        eprint(f"unknown language(s): {', '.join(unknown)}")
        eprint(f"known: {', '.join(LANG_ORDER)}")
        raise SystemExit(2)
    for lang in langs:
        requested[lang] = LANG_PRESETS[lang]

    for idx, text in enumerate(args.text or [], start=1):
        requested[f"text{idx}"] = text

    for idx, file_name in enumerate(args.text_file or [], start=1):
        p = Path(file_name)
        try:
            content = p.read_text(encoding="utf-8")
        except OSError as exc:
            eprint(f"cannot read {p}: {exc}")
            raise SystemExit(2)
        requested[p.name or f"file{idx}"] = content

    if args.cps:
        try:
            cps = parse_cps(args.cps)
        except ValueError as exc:
            eprint(str(exc))
            raise SystemExit(2)
        # Store as characters; surrogate pairs are irrelevant for our targets.
        requested["cps"] = "".join(chr(cp) for cp in sorted(cps) if not (0xD800 <= cp <= 0xDFFF))

    if not requested:
        eprint("nothing to check: pass --lang, --text, --text-file or --cps")
        raise SystemExit(2)
    return requested


def printable(char: str) -> str:
    if char == "\n":
        return r"\n"
    if char == "\t":
        return r"\t"
    if char == "\r":
        return r"\r"
    if char == " ":
        return "␠"
    return char


def describe(cp: int) -> str:
    try:
        return unicodedata.name(chr(cp))
    except ValueError:
        return "<unassigned>"


def report_font(
    path: Path,
    font: TTFont,
    requested: dict[str, str],
    limit: int | None,
    show_names: bool,
    quiet: bool = False,
) -> dict:
    family, subfamily = font_names(font)
    cmap = font_cmap(font)
    num_glyphs = font["maxp"].numGlyphs if "maxp" in font else None

    if not quiet:
        print()
        label = f"{path.name}"
        if family != "?":
            label += f"  [{family}{(' ' + subfamily) if subfamily else ''}]"
        print(f"{label}")
        print(f"  glyphs={num_glyphs} unicodes={len(cmap)}")

    results: dict[str, dict] = {}
    overall_ok = True
    for name, text in requested.items():
        # Keep first occurrence order, drop whitespace (its own glyph is basic).
        needed = sorted({ord(ch) for ch in text if not ch.isspace()})
        missing = [cp for cp in needed if cp not in cmap]
        covered = len(needed) - len(missing)
        ok = not missing
        overall_ok = overall_ok and ok
        results[name] = {
            "required": len(needed),
            "covered": covered,
            "missing": [
                {"codepoint": f"U+{cp:04X}", "char": chr(cp), "name": describe(cp)}
                for cp in missing
            ],
        }

        if ok:
            if not quiet:
                print(f"  {name:<14} OK        {covered}/{len(needed)}")
            continue

        shown = missing if limit is None else missing[:limit]
        if not quiet:
            chars = " ".join(printable(chr(cp)) for cp in shown)
            cps = " ".join(f"U+{cp:04X}" for cp in shown)
            more = (
                ""
                if len(shown) == len(missing)
                else f"  (+{len(missing) - len(shown)} more, use --full)"
            )
            print(
                f"  {name:<14} MISSING {len(missing)}/{len(needed)}: {chars}"
                f"   [{cps}]{more}"
            )
            if show_names:
                for cp in shown:
                    print(f"      U+{cp:04X}  {printable(chr(cp))}  {describe(cp)}")

    return {
        "path": str(path),
        "family": family,
        "subfamily": subfamily,
        "glyphs": num_glyphs,
        "unicodes": len(cmap),
        "ok": overall_ok,
        "results": results,
    }


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Report missing Unicode glyphs for fonts (dev-only).",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument("fonts", nargs="*", help="font file(s) or directory of fonts")
    parser.add_argument(
        "--lang",
        help="comma-separated language presets: " + ", ".join(LANG_ORDER)
        + " (default: all presets)",
    )
    parser.add_argument(
        "--text",
        action="append",
        help="arbitrary string to check; repeatable",
    )
    parser.add_argument(
        "--text-file",
        action="append",
        help="UTF-8 file whose characters must be covered; repeatable",
    )
    parser.add_argument(
        "--cps",
        help='codepoints or ranges, e.g. "U+0400-04FF,U+2116"',
    )
    parser.add_argument(
        "--ttc-index",
        type=int,
        default=0,
        help="face index inside a .ttc/.otc collection (default: 0)",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=40,
        help="max missing characters printed per check; 0 = unlimited (default: 40)",
    )
    parser.add_argument(
        "--full",
        action="store_true",
        help="print every missing character (same as --limit 0)",
    )
    parser.add_argument(
        "--names",
        action="store_true",
        help="print the Unicode name of every shown missing character",
    )
    parser.add_argument("--json", action="store_true", help="machine-readable output")
    parser.add_argument(
        "--list-langs",
        action="store_true",
        help="list language presets and exit",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = build_parser()
    args = parser.parse_args(argv)

    if args.list_langs:
        for lang in LANG_ORDER:
            print(f"{lang}: {LANG_PRESETS[lang]}")
        return 0

    if not args.fonts:
        parser.error("the following arguments are required: fonts")

    limit = None if args.full or args.limit == 0 else args.limit
    if limit is not None and limit < 0:
        eprint("--limit must be >= 0")
        return 2
    fonts = collect_fonts(args.fonts)
    if not fonts:
        eprint("no font files found")
        return 2

    requested = collect_requested(args)

    reports: list[dict] = []
    for path in fonts:
        try:
            font = load_font(path, args.ttc_index)
        except Exception as exc:
            eprint(f"cannot read font {path}: {exc}")
            return 2
        try:
            reports.append(
                report_font(
                    path,
                    font,
                    requested,
                    limit,
                    args.names,
                    quiet=args.json,
                )
            )
        except Exception as exc:
            eprint(f"cannot analyze {path}: {exc}")
            return 2
        finally:
            font.close()

    if args.json:
        print(
            json.dumps(
                {"fonts": reports, "ok": all(r["ok"] for r in reports)},
                ensure_ascii=False,
                indent=2,
            )
        )

    return 0 if all(r["ok"] for r in reports) else 1


if __name__ == "__main__":
    raise SystemExit(main())
