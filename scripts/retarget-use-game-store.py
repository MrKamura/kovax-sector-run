from pathlib import Path

root = Path(__file__).resolve().parents[1] / "src"
for p in root.rglob("*"):
    if p.suffix not in (".ts", ".tsx"):
        continue
    text = p.read_text(encoding="utf-8")
    new = text.replace(
        'import { useGameStore } from "@/store/gameStore";',
        'import { useGameStore } from "@/store/useGameStore";',
    )
    new = new.replace(
        'import { useGameStore, gameStore } from "@/store/gameStore";',
        'import { gameStore } from "@/store/gameStore";\nimport { useGameStore } from "@/store/useGameStore";',
    )
    if new != text:
        p.write_text(new, encoding="utf-8", newline="\n")
        print("updated", p)
