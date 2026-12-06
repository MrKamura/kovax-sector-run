#!/usr/bin/env python3
"""Report leftover mojibake / suspicious sequences in docs."""
from __future__ import annotations

from pathlib import Path
import re

PATTERNS = [
    ("cp1251_punct", re.compile(r"вЂ.|в†.|вњ.|в”.|в•.")),
    ("replacement", re.compile(r"\ufffd")),
    ("latin1_utf8", re.compile(r"Ã[\x80-\xBF]|Â[\x80-\xBF]")),
    # Cyrillic lookalikes often from UTF-8 Russian misread as Latin-1 then as UTF-8
    ("cyr_mojibake", re.compile(r"(?:Ð|Ñ)[\x80-\xBF]")),
]

SKIP = {"node_modules", "client-dist", ".git", "dist", "public", "src", "server"}


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    files: list[Path] = []
    for p in root.rglob("*"):
        if not p.is_file():
            continue
        if any(x in p.parts for x in SKIP) and "docs" not in p.parts and ".cursor" not in p.parts:
            if p.parent != root:
                continue
        if p.suffix.lower() in {".md", ".mdc"}:
            files.append(p)
    for name in ("CHANGELOG.md", "README.md", "AGENTS.md", "NATIVE_MIGRATION.md"):
        p = root / name
        if p.exists():
            files.append(p)
    files = sorted(set(files))
    any_hit = False
    for p in files:
        text = p.read_text(encoding="utf-8")
        hits = []
        for label, rx in PATTERNS:
            found = rx.findall(text)
            if found:
                hits.append(f"{label}={sorted(set(found))[:8]}(n={len(found)})")
        if hits:
            any_hit = True
            print(f"{p.relative_to(root)}: {'; '.join(hits)}")
    if not any_hit:
        print("all clean")


if __name__ == "__main__":
    main()
