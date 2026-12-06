#!/usr/bin/env python3
"""Fix UTF-8 mojibake in documentation (punctuation + box-drawing)."""
from __future__ import annotations

from pathlib import Path
import re

# UTF-8 bytes were mis-decoded as Windows-1251 and re-saved as UTF-8.
REPLACEMENTS: dict[str, str] = {
    # dashes / quotes / arrows
    "вЂ”": "—",
    "вЂ“": "–",
    "вЂ¦": "…",
    "вЂў": "•",
    "вЂњ": "“",
    "вЂќ": "”",
    "вЂ": "‘",
    "вЂ™": "’",
    "в†’": "→",
    "в†ђ": "←",
    "в†“": "↓",
    "в†‘": "↑",
    "вњ“": "✓",
    "вњ•": "✕",
    # box drawing (common in tree diagrams)
    "в”Њ": "┌",
    "в”ђ": "┐",
    "в””": "└",
    "в”": "┘",
    "в”њ": "├",
    "в”¤": "┤",
    "в”¬": "┬",
    "в”ґ": "┴",
    "в”ј": "┼",
    "в”Ђ": "─",
    "в”‚": "│",
    "в•ђ": "═",
    "в•‘": "║",
    "в•”": "╔",
    "в••": "╗",
    "в•љ": "╚",
    "в•ќ": "╝",
    "в•њ": "╠",
    "в•Ј": "╣",
    "в•Ј": "╣",
    "в•¤": "╦",
    "в•§": "╩",
    "в•Є": "╬",
}

# After fix, anything still matching these prefixes is suspicious.
SCAN = re.compile(r"вЂ.|в†.|вњ.|в”.|в•.")

SKIP_DIRS = {
    "node_modules",
    "client-dist",
    ".git",
    "server",
    "dist",
    "public",
    "src",  # only documentation; src has its own encoding issues handled separately
}


def iter_docs(root: Path) -> list[Path]:
    out: list[Path] = []
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        if any(part in SKIP_DIRS for part in p.parts):
            # still allow docs under .cursor/rules
            if ".cursor" not in p.parts and "docs" not in p.parts:
                if p.parent != root:
                    continue
        if p.suffix.lower() in {".md", ".mdc"}:
            out.append(p)
    for name in ("CHANGELOG.md", "README.md", "AGENTS.md", "NATIVE_MIGRATION.md"):
        p = root / name
        if p.exists():
            out.append(p)
    # docs/ explicitly
    docs = root / "docs"
    if docs.exists():
        out.extend(docs.rglob("*.md"))
    cursor = root / ".cursor"
    if cursor.exists():
        out.extend(cursor.rglob("*.mdc"))
        out.extend(cursor.rglob("*.md"))
    return sorted({p.resolve() for p in out if p.is_file()})


def fix_file(path: Path) -> tuple[bool, list[str]]:
    text = path.read_text(encoding="utf-8")
    orig = text
    # Longer keys first not needed (all same-ish length), but apply all
    for bad, good in REPLACEMENTS.items():
        text = text.replace(bad, good)
    changed = text != orig
    if changed:
        path.write_text(text, encoding="utf-8", newline="\n")
        text = path.read_text(encoding="utf-8")
    remaining = sorted(set(SCAN.findall(text)))
    return changed, remaining


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    changed_files: list[str] = []
    dirty: list[tuple[str, list[str]]] = []
    for path in iter_docs(root):
        changed, remaining = fix_file(path)
        rel = str(path.relative_to(root))
        if changed:
            changed_files.append(rel)
            print(f"fixed: {rel}")
        if remaining:
            dirty.append((rel, remaining))
    print("---")
    print("changed:", changed_files or "(none)")
    print("still_suspicious:", dirty or "(none)")


if __name__ == "__main__":
    main()
