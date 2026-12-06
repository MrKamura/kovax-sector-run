import styles from "@/page.module.css";
import { useGameStore } from "@/store/gameStore";
import { KeeperPreview3D } from "./KeeperPreview3D";
import {
  KEEPER_MONSTER_LEVEL,
  KEEPER_SIZE_TIER_LABELS,
  isMonsterForm,
  sizeTierFromLevel,
  type KeeperSizeTier,
} from "../../server/game/shared/keeperAppearance";

type LevelUpOverlayProps = {
  level: number;
  onDismiss: () => void;
};

export function LevelUpOverlay({ level, onDismiss }: LevelUpOverlayProps) {
  const keeperAppearance = useGameStore((s) => s.keeperAppearance);

  const currentTier = sizeTierFromLevel(level);
  const previousTier = sizeTierFromLevel(level - 1);
  const evolved = currentTier > previousTier;
  const becameMonster = isMonsterForm(currentTier) && !isMonsterForm(previousTier);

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
              <span className={styles.levelUpEvolutionIcon}>
                {becameMonster ? "✺" : "🧬"}
              </span>
              <span className={styles.levelUpEvolutionTitle}>
                {becameMonster ? "Разлом!" : "Эволюция!"}
              </span>
            </div>
            <div className={styles.levelUpEvolutionPreview}>
              <KeeperPreview3D appearance={keeperAppearance} />
            </div>
            <div className={styles.levelUpEvolutionInfo}>
              <p>
                {becameMonster ? (
                  <>
                    Максимальный уровень {KEEPER_MONSTER_LEVEL}: вы стали{" "}
                    <strong>
                      {KEEPER_SIZE_TIER_LABELS[currentTier as KeeperSizeTier]}
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Ваша форма эволюционировала:{" "}
                    <strong>
                      {KEEPER_SIZE_TIER_LABELS[currentTier as KeeperSizeTier]}
                    </strong>
                  </>
                )}
              </p>
              <p className={styles.levelUpEvolutionHint}>
                {becameMonster
                  ? "Ядро раскололось • только косметика"
                  : `Tier ${currentTier} • Размер увеличен`}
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
