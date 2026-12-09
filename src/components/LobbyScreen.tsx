import { useState, useEffect } from "react";
import { useGameStore } from "@/store/gameStore";
import { KeeperPreview3D } from "./KeeperPreview3D";
import { KeeperEvolutionPanel } from "./KeeperEvolutionPanel";
import { BotsDevPanel } from "./BotsDevPanel";
import { SettingsMenu } from "./SettingsMenu";
import { AchievementPanel } from "./AchievementPanel";
import { LoginRewardPopup } from "./LoginRewardPopup";
import { OfflineRewardPopup } from "./OfflineRewardPopup";
import { BasePanel } from "./BasePanel";
import {
  computeKeeperAppearance,
  KEEPER_SIZE_TIER_LABELS,
  isMonsterForm,
} from "../../server/game/shared/keeperAppearance";
import { keeperAppearanceKey, preloadCosmicCellGlb, preloadKeeperLightningGlb, preloadKeeperSpeedEffectGlb } from "./Arena3D/createKeeperMesh";
import { GAME_TITLE } from "@/constants";
import styles from "@/page.module.css";

type LobbyScreenProps = {
  onPlay: () => void;
};

export function LobbyScreen({ onPlay }: LobbyScreenProps) {
  const player = useGameStore((s) => s.player);
  const user = useGameStore((s) => s.user);
  const keeperAppearance = useGameStore((s) => s.keeperAppearance);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const logout = useGameStore((s) => s.logout);

  // Retention slice
  const loginStreak = useGameStore((s) => s.loginStreak);
  const offlineProgress = useGameStore((s) => s.offlineProgress);
  const achievements = useGameStore((s) => s.achievements);
  const pendingLoginReward = useGameStore((s) => s.pendingLoginReward);
  const pendingOfflineReward = useGameStore((s) => s.pendingOfflineReward);
  const claimLoginReward = useGameStore((s) => s.claimLoginReward);
  const claimOfflineProgress = useGameStore((s) => s.claimOfflineProgress);
  const loadLoginStreak = useGameStore((s) => s.loadLoginStreak);
  const loadOfflineProgress = useGameStore((s) => s.loadOfflineProgress);
  const loadAchievements = useGameStore((s) => s.loadAchievements);
  const clearPendingLoginReward = useGameStore((s) => s.clearPendingLoginReward);
  const clearPendingOfflineReward = useGameStore((s) => s.clearPendingOfflineReward);

  // Push notification state
  const pushPermission = useGameStore((s) => s.pushPermission);
  const pushSubscribed = useGameStore((s) => s.pushSubscribed);
  const requestPushPermission = useGameStore((s) => s.requestPushPermission);
  const subscribePush = useGameStore((s) => s.subscribePush);
  const unsubscribePush = useGameStore((s) => s.unsubscribePush);
  const loadPushState = useGameStore((s) => s.loadPushState);

  // Base slice
  const baseInfo = useGameStore((s) => s.baseInfo);
  const loadBase = useGameStore((s) => s.loadBase);

  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [evolutionPanelOpen, setEvolutionPanelOpen] = useState(false);
  const [botsPanelOpen, setBotsPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [basePanelOpen, setBasePanelOpen] = useState(false);

  // Load retention data on mount
  useEffect(() => {
    void loadLoginStreak();
    void loadOfflineProgress();
    void loadAchievements();
    void claimLoginReward(); // Auto-claim daily reward
    void loadPushState();
    void loadBase();
    
    // Preload GLB models for cosmic form preview
    void preloadCosmicCellGlb();
    void preloadKeeperLightningGlb();
    void preloadKeeperSpeedEffectGlb();
  }, []);

  const unlockedCount = achievements.filter(a => a.unlocked).length;
  const totalCount = achievements.length || 30;

  // Prefer store/API appearance (same as Arena3D presence); never invent empty-playstyle look.
  const appearance =
    keeperAppearance ??
    (player && user
      ? computeKeeperAppearance(
          player.level ?? 1,
          player.mutations?.skillLevels ?? {},
          {},
          user.id
        )
      : null);

  const level = player?.level ?? 1;
  const exp = player?.exp ?? 0;
  const expToNext = player?.expToNext ?? 100;
  const expRatio = Math.max(0, Math.min(1, exp / expToNext));
  const resources = player?.resources ?? { scrap: 0, tokens: 0 };

  return (
    <div className={styles.lobbyContainer}>
      <div className={styles.lobbyCard}>
        {/* Header with streak */}
        <div className={styles.lobbyHeader}>
          <p className={styles.lobbyGameTitle}>{GAME_TITLE}</p>
          <div className={styles.lobbyHeaderRow}>
            <h1 className={styles.lobbyTitle}>Лобби</h1>
            {loginStreak && loginStreak.currentStreak > 0 && (
              <div className={styles.lobbyStreakBadge}>
                🔥 {loginStreak.currentStreak}
              </div>
            )}
          </div>
          <div className={styles.lobbyNickname}>{user?.nickname ?? "—"}</div>
        </div>

        <div className={styles.lobbyBody}>
          {/* 3D Character Preview */}
          <div className={styles.lobbyPreviewWrapper}>
            {appearance ? (
              <KeeperPreview3D
                key={keeperAppearanceKey(appearance)}
                appearance={appearance}
              />
            ) : (
              <div className={styles.lobbyPreviewPlaceholder}>
                Загрузка персонажа...
              </div>
            )}
          </div>

          {/* Player Stats */}
          <div className={styles.lobbyStats}>
            <div className={styles.lobbyStatRow}>
              <span className={styles.lobbyStatLabel}>Уровень</span>
              <span className={styles.lobbyStatValue}>{level}</span>
            </div>
            <div className={styles.lobbyStatRow}>
              <span className={styles.lobbyStatLabel}>Опыт</span>
              <div className={styles.lobbyExpBar}>
                <div
                  className={styles.lobbyExpFill}
                  style={{ width: `${expRatio * 100}%` }}
                />
                <span className={styles.lobbyExpText}>
                  {exp} / {expToNext}
                </span>
              </div>
            </div>
            <div className={styles.lobbyStatRow}>
              <span className={styles.lobbyStatLabel}>Энергия</span>
              <span className={styles.lobbyStatValue}>{resources.scrap}</span>
            </div>
            <div className={styles.lobbyStatRow}>
              <span className={styles.lobbyStatLabel}>Токены</span>
              <span className={styles.lobbyStatValue}>{resources.tokens}</span>
            </div>
            {appearance && (
              <>
                <div className={styles.lobbyStatRow}>
                  <span className={styles.lobbyStatLabel}>Архетип</span>
                  <span className={styles.lobbyStatValue}>
                    {appearance.archetype}
                  </span>
                </div>
                <div className={styles.lobbyStatRow}>
                  <span className={styles.lobbyStatLabel}>Форма</span>
                  <span className={styles.lobbyStatValue}>
                    {KEEPER_SIZE_TIER_LABELS[appearance.sizeTier] ??
                      `Tier ${appearance.sizeTier}`}
                    {isMonsterForm(appearance.sizeTier) ? " 👹" : ""}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Quick info cards */}
          <div className={styles.lobbyInfoCards}>
            {/* Login streak card */}
            <div className={styles.lobbyInfoCard} onClick={() => {}}>
              <div className={styles.lobbyInfoCardIcon}>🔥</div>
              <div className={styles.lobbyInfoCardBody}>
                <div className={styles.lobbyInfoCardTitle}>Ежедневный вход</div>
                <div className={styles.lobbyInfoCardValue}>
                  {loginStreak?.currentStreak ?? 0} дней
                </div>
                {loginStreak?.canClaimToday && (
                  <button className={styles.lobbyInfoCardButton} onClick={(e) => { e.stopPropagation(); void claimLoginReward(); }}>
                    Забрать
                  </button>
                )}
              </div>
            </div>

            {/* Achievements card */}
            <div className={styles.lobbyInfoCard} onClick={() => setAchievementsOpen(true)}>
              <div className={styles.lobbyInfoCardIcon}>🏆</div>
              <div className={styles.lobbyInfoCardBody}>
                <div className={styles.lobbyInfoCardTitle}>Достижения</div>
                <div className={styles.lobbyInfoCardValue}>
                  {unlockedCount}/{totalCount}
                </div>
                <div className={styles.lobbyInfoCardProgress}>
                  <div className={styles.lobbyInfoCardProgressFill} style={{ width: `${(unlockedCount / totalCount) * 100}%` }} />
                </div>
              </div>
            </div>

            {/* Offline progress card */}
            {offlineProgress && (
              <div className={styles.lobbyInfoCard} onClick={() => {}}>
                <div className={styles.lobbyInfoCardIcon}>⏰</div>
                <div className={styles.lobbyInfoCardBody}>
                  <div className={styles.lobbyInfoCardTitle}>Оффлайн-прогресс</div>
                  <div className={styles.lobbyInfoCardValue}>
                    {offlineProgress.scrapEarned} скрапа, {offlineProgress.tokensEarned} токенов
                  </div>
                  <button className={styles.lobbyInfoCardButton} onClick={(e) => { e.stopPropagation(); void claimOfflineProgress(); }}>
                    Забрать
                  </button>
                </div>
              </div>
            )}

            {/* Push notification card */}
            {pushPermission !== "unsupported" && (
              <div className={styles.lobbyInfoCard}>
                <div className={styles.lobbyInfoCardIcon}>🔔</div>
                <div className={styles.lobbyInfoCardBody}>
                  <div className={styles.lobbyInfoCardTitle}>Уведомления</div>
                  <div className={styles.lobbyInfoCardValue}>
                    {pushPermission === "granted" 
                      ? (pushSubscribed ? "Включены" : "Разрешены")
                      : pushPermission === "denied"
                        ? "Заблокированы"
                        : "Не включены"}
                  </div>
                  {pushPermission === "default" && (
                    <button 
                      className={styles.lobbyInfoCardButton}
                      onClick={() => void requestPushPermission()}
                    >
                      Включить
                    </button>
                  )}
                  {pushPermission === "granted" && !pushSubscribed && (
                    <button 
                      className={styles.lobbyInfoCardButton}
                      onClick={() => void subscribePush()}
                    >
                      Подписаться
                    </button>
                  )}
                  {pushPermission === "granted" && pushSubscribed && (
                    <button 
                      className={styles.lobbyInfoCardButton}
                      onClick={() => void unsubscribePush()}
                      style={{ background: "linear-gradient(135deg, #ff6b6b, #ee5a5a)" }}
                    >
                      Отключить
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Base card */}
            <div className={styles.lobbyInfoCard} onClick={() => setBasePanelOpen(true)}>
              <div className={styles.lobbyInfoCardIcon}>🏗️</div>
              <div className={styles.lobbyInfoCardBody}>
                <div className={styles.lobbyInfoCardTitle}>База</div>
                <div className={styles.lobbyInfoCardValue}>
                  {baseInfo ? `Уровень ${baseInfo.level}` : "Загрузка..."}
                </div>
                {baseInfo && (
                  <div className={styles.lobbyInfoCardProgress}>
                    <div
                      className={styles.lobbyInfoCardProgressFill}
                      style={{
                        width: `${(baseInfo.modules.filter((m) => m.level > 0).length / baseInfo.modules.length) * 100}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className={styles.lobbyActions}>
          <button
            type="button"
            className={styles.lobbyPlayButton}
            onClick={onPlay}
          >
            Играть
          </button>
          {user?.isAdmin && (
            <>
              <button
                type="button"
                className={styles.lobbySecondaryButton}
                onClick={() => setEvolutionPanelOpen(true)}
              >
                🧬 Эволюция
              </button>
              <button
                type="button"
                className={styles.lobbySecondaryButton}
                onClick={() => setBotsPanelOpen(true)}
              >
                🤖 Боты
              </button>
            </>
          )}
          <button
            type="button"
            className={styles.lobbySecondaryButton}
            onClick={() => setSettingsOpen(true)}
          >
            ⚙ Настройки
          </button>
          <button
            type="button"
            className={styles.lobbySecondaryButton}
            onClick={() => void logout()}
          >
            Выход
          </button>
        </div>
      </div>

      {/* Modals */}
      {achievementsOpen && (
        <AchievementPanel onClose={() => setAchievementsOpen(false)} />
      )}
      {pendingLoginReward && (
        <LoginRewardPopup reward={pendingLoginReward} onClose={clearPendingLoginReward} />
      )}
      {pendingOfflineReward && (
        <OfflineRewardPopup reward={pendingOfflineReward} onClose={clearPendingOfflineReward} />
      )}

      {botsPanelOpen && user?.isAdmin && (
        <BotsDevPanel onClose={() => setBotsPanelOpen(false)} />
      )}

      {evolutionPanelOpen && appearance && user?.isAdmin && (
        <KeeperEvolutionPanel
          currentAppearance={appearance}
          onClose={() => setEvolutionPanelOpen(false)}
          onSave={async (a) => {
            try {
              const res = await fetch('/api/dev/keeper/appearance', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ appearance: a }),
              });
              if (!res.ok) {
                console.error('Failed to save appearance:', await res.text());
              } else {
                console.log('Appearance saved successfully');
              }
            } catch (err) {
              console.error('Error saving appearance:', err);
            }
            setEvolutionPanelOpen(false);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsMenu
          userEmail={user?.email ?? ""}
          musicVolume={musicVolume}
          sfxVolume={sfxVolume}
          onMusicVolumeChange={setMusicVolume}
          onSfxVolumeChange={setSfxVolume}
          onClose={() => setSettingsOpen(false)}
          onContinue={() => setSettingsOpen(false)}
          onExitGame={() => {
            setSettingsOpen(false);
          }}
          onExitAndLogout={() => {
            setSettingsOpen(false);
            void logout();
          }}
          exitCountdown={null}
        />
      )}

      {basePanelOpen && <BasePanel onClose={() => setBasePanelOpen(false)} />}
    </div>
  );
}