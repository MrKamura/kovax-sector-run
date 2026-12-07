import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import styles from "@/page.module.css";

type Props = { onClose: () => void };

const CATEGORY_LABELS: Record<string, string> = {
  pve: "⚔️ PvE",
  pvp: "🗡️ PvP",
  exploration: "🗺️ Исследование",
  social: "💬 Социальное",
  survival: "🛡️ Выживание",
  special: "✨ Особые",
};

export function AchievementPanel({ onClose }: Props) {
  const achievements = useGameStore((s) => s.achievements);
  const claimAchievementReward = useGameStore((s) => s.claimAchievementReward);
  const [filter, setFilter] = useState<string>("all");

  const filtered = filter === "all" ? achievements : achievements.filter(a => a.category === filter);
  const categories = [...new Set(achievements.map(a => a.category))];

  return (
    <div className={styles.achievementOverlay} onClick={onClose}>
      <div className={styles.achievementPanel} onClick={(e) => e.stopPropagation()}>
        <div className={styles.achievementHeader}>
          <h2>Достижения</h2>
          <button onClick={onClose}>✕</button>
        </div>

        {/* Category filter tabs */}
        <div className={styles.achievementTabs}>
          <button className={filter === "all" ? styles.achievementTabActive : styles.achievementTab} onClick={() => setFilter("all")}>
            Все
          </button>
          {categories.map(cat => (
            <button key={cat} className={filter === cat ? styles.achievementTabActive : styles.achievementTab} onClick={() => setFilter(cat)}>
              {CATEGORY_LABELS[cat] ?? cat}
            </button>
          ))}
        </div>

        {/* Achievement list */}
        <div className={styles.achievementList}>
          {filtered.map(ach => (
            <div key={ach.achievementKey} className={`${styles.achievementItem} ${ach.unlocked ? styles.achievementUnlocked : ""}`}>
              <div className={styles.achievementIcon}>{ach.icon}</div>
              <div className={styles.achievementInfo}>
                <div className={styles.achievementName}>{ach.name}</div>
                <div className={styles.achievementDesc}>{ach.description}</div>
                {!ach.unlocked && (
                  <div className={styles.achievementProgress}>
                    <div className={styles.achievementProgressFill} style={{ width: `${ach.progress * 100}%` }} />
                    <span className={styles.achievementProgressText}>
                      {ach.currentValue} / {ach.conditionTarget}
                    </span>
                  </div>
                )}
              </div>
              <div className={styles.achievementReward}>
                {ach.unlocked && !ach.rewardClaimed ? (
                  <button className={styles.achievementClaimBtn} onClick={() => void claimAchievementReward(ach.achievementKey)}>
                    Забрать
                  </button>
                ) : ach.unlocked ? (
                  <span className={styles.achievementClaimed}>✅</span>
                ) : (
                  <span className={styles.achievementRewardPreview}>
                    {ach.rewardTokens > 0 && `${ach.rewardTokens} 🪙`}
                    {ach.rewardCosmetic && ` + ${ach.rewardCosmetic}`}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}