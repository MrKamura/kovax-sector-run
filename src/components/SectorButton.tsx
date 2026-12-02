import { useMemo, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { getCurrentSocket } from "@/lib/globalSocket";
import styles from "@/page.module.css";

const GRADE_META: Record<number, { title: string; color: string }> = {
  1: { title: "Белый", color: "#ffffff" },
  2: { title: "Зелёный", color: "#2ecc71" },
  3: { title: "Жёлтый", color: "#f1c40f" },
  4: { title: "Фиолетовый", color: "#9b59b6" },
  5: { title: "Золотой", color: "#f39c12" },
};

function sectorIdFor(level: number, grade: number): string {
  return `L${level}-0${grade}`;
}

function gradeFromSectorId(id: string | null | undefined): number {
  if (!id) return 1;
  const m = id.match(/-0?(\d)$/);
  return Math.max(1, Math.min(5, m ? parseInt(m[1], 10) : 1));
}

export function SectorButton() {
  const meta = useGameStore((s) => s.currentSectorMeta);
  const sectorId = useGameStore((s) => s.currentSectorId);
  const [isOpen, setIsOpen] = useState(false);
  const [busyGrade, setBusyGrade] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolvedGrade = meta?.grade ?? gradeFromSectorId(meta?.id ?? sectorId);
  const resolvedLevel = meta?.level ?? (() => {
    const m = (meta?.id ?? sectorId ?? "").match(/^L([1-5])/);
    return m ? parseInt(m[1], 10) : 1;
  })();

  const lowerGrades = useMemo(() => {
    const list: { grade: number; id: string; title: string; color: string }[] = [];
    for (let g = resolvedGrade - 1; g >= 1; g--) {
      const m = GRADE_META[g];
      list.push({
        grade: g,
        id: sectorIdFor(resolvedLevel, g),
        title: m?.title ?? `Грейд ${g}`,
        color: m?.color ?? "#888",
      });
    }
    return list;
  }, [resolvedGrade, resolvedLevel]);

  const travel = (targetGrade: number, targetSectorId: string) => {
    const socket = getCurrentSocket();
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError("Нет соединения с сервером — обновите страницу");
      return;
    }
    setError(null);
    setBusyGrade(targetGrade);

    const onMessage = (e: MessageEvent) => {
      try {
        const msg = JSON.parse(String(e.data));
        if (msg.type !== "travel_lower_grade_result") return;
        socket.removeEventListener("message", onMessage);
        setBusyGrade(null);
        if (msg.ok) {
          setIsOpen(false);
        } else {
          setError(String(msg.error || "Не удалось переместиться"));
        }
      } catch {
        /* ignore */
      }
    };
    socket.addEventListener("message", onMessage);
    socket.send(
      JSON.stringify({
        type: "travel_lower_grade",
        targetGrade,
        targetSectorId,
      })
    );
    setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      setBusyGrade((g) => (g === targetGrade ? null : g));
    }, 4000);
  };

  const currentTitle =
    meta?.title || GRADE_META[resolvedGrade]?.title || "—";
  const currentColor = meta?.color || GRADE_META[resolvedGrade]?.color || "#888";
  const currentId = meta?.id ?? sectorId ?? "—";

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className={styles.sectorButton}
        onClick={() => {
          setError(null);
          setIsOpen(true);
        }}
        title="Сектора"
        aria-label="Сектора"
      >
        <span className={styles.sectorButtonIcon} style={{ color: currentColor }}>
          ◈
        </span>
      </button>

      {isOpen && (
        <>
          <div
            className={styles.questPanelOverlay}
            onClick={() => setIsOpen(false)}
            role="presentation"
          />
          <div className={styles.sectorPanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.questModalHeader}>
              <h2 className={styles.questModalTitle}>Сектора</h2>
              <button
                type="button"
                className={styles.questModalClose}
                onClick={() => setIsOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </div>

            <div className={styles.sectorCurrent}>
              <span className={styles.sectorCurrentLabel}>Сейчас</span>
              <div className={styles.sectorRow}>
                <span className={styles.sectorSwatch} style={{ background: currentColor }} />
                <div className={styles.sectorRowText}>
                  <strong>{currentId}</strong>
                  <span>
                    {currentTitle} · ур. {resolvedLevel}
                  </span>
                </div>
              </div>
            </div>

            <p className={styles.sectorHint}>
              Можно перейти на сектор меньшего цвета (грейда) без чёрной дыры. На более высокий
              грейд — только через чёрную дыру.
            </p>

            {error && <div className={styles.sectorError}>{error}</div>}

            {lowerGrades.length === 0 ? (
              <div className={styles.sectorEmpty}>Вы уже в самом низком грейде (белый).</div>
            ) : (
              <ul className={styles.sectorList}>
                {lowerGrades.map((g) => (
                  <li key={g.id} className={styles.sectorListItem}>
                    <div className={styles.sectorRow}>
                      <span className={styles.sectorSwatch} style={{ background: g.color }} />
                      <div className={styles.sectorRowText}>
                        <strong>{g.id}</strong>
                        <span>{g.title}</span>
                      </div>
                      <button
                        type="button"
                        className={styles.sectorTravelBtn}
                        disabled={busyGrade === g.grade}
                        onClick={() => travel(g.grade, g.id)}
                      >
                        {busyGrade === g.grade ? "…" : "Перейти"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
