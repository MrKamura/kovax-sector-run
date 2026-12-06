import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { KeeperPreview3D } from "./KeeperPreview3D";
import { KeeperEvolutionPanel } from "./KeeperEvolutionPanel";
import { BotsDevPanel } from "./BotsDevPanel";
import { SettingsMenu } from "./SettingsMenu";
import {
  computeKeeperAppearance,
  parseKeeperAppearance,
  KEEPER_SIZE_TIER_LABELS,
  isMonsterForm,
} from "../../server/game/shared/keeperAppearance";
import { keeperAppearanceKey } from "./Arena3D/createKeeperMesh";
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

  const [evolutionPanelOpen, setEvolutionPanelOpen] = useState(false);
  const [botsPanelOpen, setBotsPanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Prefer store/API appearance (same as Arena3D presence); never invent empty-playstyle look.
  const appearance =
    keeperAppearance ??
    parseKeeperAppearance(player?.appearance) ??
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
        </div>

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
    </div>
  );
}