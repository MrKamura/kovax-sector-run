import styles from "@/page.module.css";

type Props = {
  reward: { tokens: number; scrap: number; chest: boolean; streak: number };
  onClose: () => void;
};

export function LoginRewardPopup({ reward, onClose }: Props) {
  return (
    <div className={styles.rewardOverlay} onClick={onClose}>
      <div className={styles.rewardPopup} onClick={(e) => e.stopPropagation()}>
        <div className={styles.rewardIcon}>🔥</div>
        <h3 className={styles.rewardTitle}>Ежедневная награда!</h3>
        <p className={styles.rewardStreak}>Серия: {reward.streak} дней</p>
        <div className={styles.rewardItems}>
          {reward.tokens > 0 && (
            <div className={styles.rewardItem}>
              <span className={styles.rewardItemIcon}>🪙</span>
              <span>{reward.tokens} токенов</span>
            </div>
          )}
          {reward.scrap > 0 && (
            <div className={styles.rewardItem}>
              <span className={styles.rewardItemIcon}>⚙️</span>
              <span>{reward.scrap} скрапа</span>
            </div>
          )}
          {reward.chest && (
            <div className={styles.rewardItem}>
              <span className={styles.rewardItemIcon}>🎁</span>
              <span>Сундук с косметикой!</span>
            </div>
          )}
        </div>
        <button className={styles.rewardClaimBtn} onClick={onClose}>
          Отлично!
        </button>
      </div>
    </div>
  );
}