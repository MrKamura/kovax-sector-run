import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { KeeperPreview3D } from "./KeeperPreview3D";
import { KeeperEvolutionPanel } from "./KeeperEvolutionPanel";
import { BotsDevPanel } from "./BotsDevPanel";
import { SettingsMenu } from "./SettingsMenu";
import { computeKeeperAppearance } from "../../server/game/shared/keeperAppearance";
import { GAME_TITLE } from "@/constants";
import styles from "@/page.module.css";

type LobbyScreenProps = {
  onPlay: () => void;
};

export function LobbyScreen({ onPlay }: LobbyScreenProps) {
  const player = useGameStore((s) => s.player);
  const user = useGameStore((s) => s.user);
  const keeperAppearance = useGameStore((s) => s.keeperAppearance);
  
  // DEBUG: log user state on every render
  console.log('[LobbyScreen] render - user:', user, 'isAdmin:', user?.isAdmin);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const logout = useGameStore((s) => s.logout);

  const [evolutionPanelOpen, setEvolutionPanelOpen] = useState(false);
  const [botsPanelOpen, setBotsPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const devMode = useGameStore((s) => s.devMode);
  const setDevMode = useGameStore((s) => s.setDevMode);

  // Fallback appearance if not yet loaded from Phaser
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
        <div className={styles.lobbyHeader}>
          <p className={styles.lobbyGameTitle}>{GAME_TITLE}</p>
          <h1 className={styles.lobbyTitle}>Лобби</h1>
          <div className={styles.lobbyNickname}>{user?.nickname ?? "—"}</div>
        </div>

        <div className={styles.lobbyBody}>
          {/* 3D Character Preview */}
          <div className={styles.lobbyPreviewWrapper}>
            {appearance ? (
              <KeeperPreview3D appearance={appearance} />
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
                  <span className={styles.lobbyStatLabel}>Размер</span>
                  <span className={styles.lobbyStatValue}>
                    Tier {appearance.sizeTier}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className={styles.lobbyActions}>
          <button
            type="button"
            className={styles.lobbyPlayButton}
            onClick={onPlay}
          >
            Играть
          </button>
          {/* DEBUG: show isAdmin status */}
          {import.meta.env.DEV && (
            <div style={{ fontSize: 11, color: '#888', gridColumn: '1 / -1', textAlign: 'center' }}>
              DEBUG: isAdmin={String(user?.isAdmin)} | user.id={user?.id}
            </div>
          )}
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
              <label className={styles.lobbyDevModeCheckbox}>
                <input
                  type="checkbox"
                  checked={devMode}
                  onChange={(e) => setDevMode(e.target.checked)}
                />
                <span>Режим разработчика</span>
              </label>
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

      {botsPanelOpen && user?.isAdmin && devMode && (
        <BotsDevPanel onClose={() => setBotsPanelOpen(false)} />
      )}

      {evolutionPanelOpen && appearance && user?.isAdmin && devMode && (
        <KeeperEvolutionPanel
          currentAppearance={appearance}
          onClose={() => setEvolutionPanelOpen(false)}
          onSave={(a) => {
            // TODO: persist to server
            console.log("Save appearance from lobby:", a);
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
    </div>
  );
}