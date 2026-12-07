import styles from "@/page.module.css";
import type { OfflineProgress } from "@/store/slices/retentionSlice";

type Props = {
  reward: OfflineProgress;
  onClose: () => void;
};

export function OfflineRewardPopup({ reward, onClose }: Props) {
  return (
    <div className={styles.rewardOverlay} onClick={onClose}>
      <div className={styles.rewardPopup} onClick={(e) => e.stopPropagation()}>
        <div className={styles.rewardIcon}>{reward.isStale ? "⚠️" : "⏰"}</div>
        <h3 className={styles.rewardTitle}>
          {reward.isStale ? "Нет соединения" : "Оффлайн-прогресс"}
        </h3>
        <p className={styles.rewardMessage}>{reward.message}</p>
        <div className={styles.rewardItems}>
          {reward.scrapEarned > 0 && (
            <div className={styles.rewardItem}>
              <span className={styles.rewardItemIcon}>⚙️</span>
              <span>{reward.scrapEarned} скрапа</span>
            </div>
          )}
          {reward.tokensEarned > 0 && (
            <div className={styles.rewardItem}>
              <span className={styles.rewardItemIcon}>🪙</span>
              <span>{reward.tokensEarned} токенов</span>
            </div>
          )}
        </div>
        <button className={styles.rewardClaimBtn} onClick={onClose}>
          Забрать
        </button>
      </div>
    </div>
  );
}