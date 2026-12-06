import styles from "@/page.module.css";
import { useGameStore } from "@/store/gameStore";
import { KeeperPreview3D } from "./KeeperPreview3D";

type LevelUpOverlayProps = {
  level: number;
  onDismiss: () => void;
};

function getTierForLevel(level: number): 1 | 2 | 3 | 4 | 5 {
  if (level >= 80) return 5;
  if (level >= 55) return 4;
  if (level >= 35) return 3;
  if (level >= 15) return 2;
  return 1;
}

function getTierLabel(tier: 1 | 2 | 3 | 4 | 5): string {
  const labels: Record<number, string> = {
    1: "Эмбрион",
    2: "Молодой",
    3: "Взрослый",
    4: "Продвинутый",
    5: "Апекс",
  };
  return labels[tier];
}

export function LevelUpOverlay({ level, onDismiss }: LevelUpOverlayProps) {
  const keeperAppearance = useGameStore((s) => s.keeperAppearance);
  
  // Check if this level up triggered an evolution (tier change)
  const currentTier = getTierForLevel(level);
  const previousTier = getTierForLevel(level - 1);
  const evolved = currentTier > previousTier;

  return (
    <div
      className={styles.levelUpOverlay}
      onClick={onDismiss}
      onKeyDown={(e) => e.key === "Enter" && onDismiss()}
      role="button"
      tabIndex={0}
      aria-label="Закрыть"
    >
      <div className={styles.levelUpCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.levelUpSign}>
          <span className={styles.levelUpTitle}>Уровень</span>
          <span className={styles.levelUpNumber}>{level}</span>
        </div>
        
        {evolved && keeperAppearance && (
          <div className={styles.levelUpEvolution}>
            <div className={styles.levelUpEvolutionHeader}>
              <span className={styles.levelUpEvolutionIcon}>🧬</span>
              <span className={styles.levelUpEvolutionTitle}>Эволюция!</span>
            </div>
            <div className={styles.levelUpEvolutionPreview}>
              <KeeperPreview3D appearance={keeperAppearance} />
            </div>
            <div className={styles.levelUpEvolutionInfo}>
              <p>
                Ваша форма эволюционировала: <strong>{getTierLabel(currentTier)}</strong>
              </p>
              <p className={styles.levelUpEvolutionHint}>
                Tier {currentTier} • Размер увеличен
              </p>
            </div>
          </div>
        )}
        
        {!evolved && level === 3 && (
          <div className={styles.levelUpLevel3Info}>
            <p>Увеличены здоровье, урон и размер.</p>
            <p>Доступны жёлтые секторы уровня 2.</p>
          </div>
        )}
        
        <button
          className={styles.levelUpDismiss}
          onClick={onDismiss}
          type="button"
        >
          Продолжить
        </button>
      </div>
    </div>
  );
}
