import { useEffect, useRef, useState } from "react";
import styles from "@/page.module.css";
import { useGameStore, gameStore } from "@/store/gameStore";
import SpaceArena from "@/components/SpaceArena";
import { SKILL_SLOT_COUNT } from "../server/game/shared/skills";
import { AuthScreen } from "@/components/home/AuthScreen";
import { NicknameScreen } from "./components/NicknameScreen";
import { SplashScreen } from "./components/SplashScreen";
import { IntroStoryOverlay } from "./components/IntroStoryOverlay";
import { DeathOverlay } from "./components/DeathOverlay";
import { LevelUpOverlay } from "./components/LevelUpOverlay";
import { ExitOverlay } from "./components/ExitOverlay";
import { SettingsMenu } from "@/components/SettingsMenu";
import { ChatPanel } from "@/components/ChatPanel";
import { PlayerPanel } from "@/components/PlayerPanel";
import { QuestPanel } from "@/components/QuestPanel";
import { QuestButton } from "@/components/QuestButton";
import { TournamentButton } from "@/components/TournamentButton";
import { MutationButton } from "@/components/MutationButton";
import { SectorButton } from "@/components/SectorButton";
import { QuestCompleteOverlay } from "@/components/QuestCompleteOverlay";
import { ControlHintsOverlay, PanelHintOverlay } from "@/components/TutorialOverlay";
import { KeeperEvolutionPanel } from "@/components/KeeperEvolutionPanel";
import { BotsDevPanel } from "@/components/BotsDevPanel";
import { LobbyScreen } from "@/components/LobbyScreen";
import {
  useChat,
  useIntroStory,
  useSplash,
  useCooldownTick,
  useSkillHotkeys,
  useTutorial,
} from "./hooks";

export default function Home() {
  const player = useGameStore((s) => s.player);
  const user = useGameStore((s) => s.user);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const authLoading = useGameStore((s) => s.authLoading);
  const sessionReady = useGameStore((s) => s.sessionReady);
  const error = useGameStore((s) => s.error);
  const authError = useGameStore((s) => s.authError);
  const deathInfo = useGameStore((s) => s.deathInfo);
  const lowHealthActive = useGameStore((s) => s.lowHealthActive);
  const levelUpCelebration = useGameStore((s) => s.levelUpCelebration);
  const questCompleteReward = useGameStore((s) => s.questCompleteReward);
  const clearLevelUpCelebration = useGameStore((s) => s.clearLevelUpCelebration);
  const requestRespawn = useGameStore((s) => s.requestRespawn);
  const requestRespawnVengeance = useGameStore((s) => s.requestRespawnVengeance);
  const vengeance = useGameStore((s) => s.vengeance);
  const hunted = useGameStore((s) => s.hunted);
  const sectorKillFlash = useGameStore((s) => s.sectorKillFlash);
  const setMusicVolume = useGameStore((s) => s.setMusicVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const loadSession = useGameStore((s) => s.loadSession);
  const loadPlayer = useGameStore((s) => s.loadPlayer);
  const register = useGameStore((s) => s.register);
  const login = useGameStore((s) => s.login);
  const logout = useGameStore((s) => s.logout);
  const exitCountdown = useGameStore((s) => s.exitCountdown);
  const requestExitGame = useGameStore((s) => s.requestExitGame);
  const setNickname = useGameStore((s) => s.setNickname);
  const triggerSkillSlot = useGameStore((s) => s.triggerSkillSlot);
  const setSkillSlots = useGameStore((s) => s.setSkillSlots);
  const skillCooldowns = useGameStore((s) => s.skillCooldowns);
  const playerInSafeZone = useGameStore((s) => s.playerInSafeZone);

  const [nickname, setNicknameValue] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showIntroAfterAuth, setShowIntroAfterAuth] = useState(false);
  const [draggedSkillSlot, setDraggedSkillSlot] = useState<number | null>(null);
  const [evolutionPanelOpen, setEvolutionPanelOpen] = useState(false);
  const [botsPanelOpen, setBotsPanelOpen] = useState(false);
  const [inLobby, setInLobby] = useState(true);
  const justSubmittedAuth = useRef(false);
  const gameContainerRef = useRef<HTMLDivElement>(null);
  const keeperAppearance = useGameStore((s) => s.keeperAppearance);
  const devMode = useGameStore((s) => s.devMode);
  const setDevMode = useGameStore((s) => s.setDevMode);

  const needsNickname = !!user && !user.nickname;

  const chatActive = !!user && !needsNickname;
  const chat = useChat(chatActive, user?.id ?? null);

  const splash = useSplash(!!user && showIntroAfterAuth);
  const showSplashVisible =
    !!user && showIntroAfterAuth && !splash.splashDismissed;

  const showIntroStoryActive =
    !!user && showIntroAfterAuth && splash.splashDismissed;
  const introStory = useIntroStory(
    showIntroStoryActive,
    user?.shipChoice ?? null
  );
  const showIntroStory =
    showIntroStoryActive && !introStory.introStoryDismissed;

  const isInGame = !!user && !needsNickname;
  // Wait for session to be ready before showing lobby (ensures isAdmin is loaded)
  const showLobby = isInGame && sessionReady && inLobby && !showSplashVisible && !showIntroStory;
  const showGame = isInGame && !inLobby && !showSplashVisible && !showIntroStory;
  const tutorial = useTutorial(isInGame);
  useCooldownTick(skillCooldowns, vengeance?.expiresAt);
  useSkillHotkeys(isInGame && !menuOpen && !tutorial.tutorialActive);

  useEffect(() => void loadSession(), [loadSession]);
  useEffect(() => {
    if (!user?.id) return;
    void loadPlayer();
  }, [loadPlayer, user?.id]);

  // Auto-enable dev mode for admins
  useEffect(() => {
    if (user?.isAdmin && !devMode) {
      setDevMode(true);
    }
  }, [user?.isAdmin, devMode, setDevMode]);

  useEffect(() => {
    if (levelUpCelebration) {
      const t = setTimeout(() => clearLevelUpCelebration(), 6000);
      return () => clearTimeout(t);
    }
  }, [levelUpCelebration, clearLevelUpCelebration]);

  useEffect(() => {
    if (user && justSubmittedAuth.current) {
      justSubmittedAuth.current = false;
      setShowIntroAfterAuth(true);
    }
  }, [user]);

  const resources = player?.resources ?? { scrap: 0, tokens: 0 };
  const exp = player?.exp ?? 0;
  const expToNext = player?.expToNext ?? 100;
  const expRatio = Math.max(0, Math.min(1, exp / expToNext));
  const playerLevel = player?.level ?? 1;
  const skillSlots = Array.from(
    { length: SKILL_SLOT_COUNT },
    (_, i) => (player?.skills ?? [])[i] ?? ""
  );
  const isDead = (player?.health ?? 1) <= 0;

  return (
    <div className={styles.page}>
      <div className={styles.sceneContainer}>
        {sessionReady && !authLoading && !user && (
          <AuthScreen
            onAuthSubmit={() => {
              justSubmittedAuth.current = true;
            }}
            onLogin={login}
            onRegister={register}
            authLoading={authLoading}
            authError={authError}
          />
        )}

        {user && needsNickname && (
          <NicknameScreen
            nickname={nickname}
            onNicknameChange={setNicknameValue}
            onSave={() => void setNickname(nickname)}
            onLogout={logout}
            authLoading={authLoading}
            authError={authError}
          />
        )}

        {showSplashVisible && (
          <SplashScreen
            fading={splash.splashFading}
            onAnimationEnd={splash.handleSplashFadeEnd}
          />
        )}

        {showIntroStory && (
          <IntroStoryOverlay
            charsShown={introStory.introStoryChars}
            canProceed={introStory.introStoryCanProceed}
            onProceed={introStory.dismiss}
            onSkip={introStory.skipToEnd}
          />
        )}

        {showLobby && <LobbyScreen onPlay={() => setInLobby(false)} />}

        {user && !needsNickname && showGame && (
          <div
            ref={gameContainerRef}
            className={`${styles.sceneWrapper} ${
              isDead ? styles.deadScene : ""
            } ${lowHealthActive ? styles.lowHealthScene : ""}`}
          >
            <SpaceArena paused={menuOpen || tutorial.tutorialActive} />

            <QuestPanel containerRef={gameContainerRef} />
            <div className={styles.hud}>
              <div className={styles.topRightControls}>
                <button
                  type="button"
                  className={styles.menuButton}
                  onClick={() => setMenuOpen(true)}
                >
                  Меню
                </button>
                <TournamentButton />
                <QuestButton />
                <MutationButton />
                <SectorButton />
                <button
                  type="button"
                  className={styles.menuButton}
                  onClick={() => setInLobby(true)}
                  title="Вернуться в лобби"
                >
                  🏠
                </button>
                {user?.isAdmin && devMode && (
                  <>
                    <button
                      type="button"
                      className={styles.menuButton}
                      onClick={() => setEvolutionPanelOpen(true)}
                      title="Конструктор эволюции (режим разработчика)"
                    >
                      🧬
                    </button>
                    <button
                      type="button"
                      className={styles.menuButton}
                      onClick={() => setBotsPanelOpen(true)}
                      title="Панель управления ботами (режим разработчика)"
                    >
                      🤖
                    </button>
                  </>
                )}
                <div className={styles.huntBuffs}>
                  {vengeance && vengeance.expiresAt > Date.now() && (
                    <div className={styles.vengeanceBuff} aria-label="Hunting">
                      <span className={styles.vengeanceIcon} title="Hunting">
                        ⚔
                      </span>
                      <div className={styles.vengeanceDetails}>
                        <span className={styles.vengeanceTarget}>
                          Hunting: {vengeance.targetNickname}
                        </span>
                        <span className={styles.vengeanceSector}>
                          {vengeance.targetSectorName ?? "—"}
                        </span>
                        <span className={styles.vengeanceBonus}>
                          +15% damage vs this player
                        </span>
                        <span className={styles.vengeanceTime}>
                          {Math.max(
                            0,
                            Math.ceil((vengeance.expiresAt - Date.now()) / 1000)
                          )}
                          s
                        </span>
                      </div>
                    </div>
                  )}
                  {hunted &&
                    !vengeance &&
                    hunted.expiresAt > Date.now() && (
                      <div
                        className={styles.huntedBuff}
                        aria-label="Being hunted"
                      >
                        <span
                          className={styles.huntedIcon}
                          title="Being hunted"
                        >
                          🎯
                        </span>
                        <div className={styles.huntedDetails}>
                          <span className={styles.huntedName}>
                            Hunted by: {hunted.hunterNickname}
                          </span>
                          <span className={styles.huntedTime}>
                            {Math.max(
                              0,
                              Math.ceil(
                                (hunted.expiresAt - Date.now()) / 1000
                              )
                            )}
                            s
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              </div>

              {sectorKillFlash && (
                <div className={styles.sectorKillFlash} role="alert">
                  {sectorKillFlash.killerName} killed {sectorKillFlash.victimName}
                </div>
              )}

              <div className={styles.resourcesBar}>
                <span>
                  Энергия: {resources.scrap} /{" "}
                  {10 + Math.max(0, playerLevel - 1) * 3}
                </span>
                <span>Токены: {resources.tokens}</span>
              </div>

              {error && <p className={styles.error}>{error}</p>}
            </div>

            {isDead && (
              <DeathOverlay
                killedBy={deathInfo?.killedBy ?? ""}
                killedByUserId={deathInfo?.killedByUserId}
                lostTokens={deathInfo?.lostTokens ?? 0}
                lostExp={deathInfo?.lostExp ?? 0}
                expPercent={deathInfo?.expPercent}
                tokenPercent={deathInfo?.tokenPercent}
                onRespawn={() => requestRespawn()}
                onRespawnVengeance={requestRespawnVengeance}
              />
            )}

            {questCompleteReward && (
              <QuestCompleteOverlay
                rewardExp={questCompleteReward.exp}
                rewardTokens={questCompleteReward.tokens}
                onClose={() => gameStore.getState().setQuestCompleteReward(null)}
              />
            )}

            {levelUpCelebration && (
              <LevelUpOverlay
                level={levelUpCelebration.level}
                onDismiss={() => clearLevelUpCelebration()}
              />
            )}

            {exitCountdown !== null && (
              <ExitOverlay countdown={exitCountdown} />
            )}

            {tutorial.showControlHints && (
              <ControlHintsOverlay onDismiss={tutorial.dismissControlHints} />
            )}
            {tutorial.showPanelHint && (
              <PanelHintOverlay
                title={tutorial.showPanelHint.title}
                description={tutorial.showPanelHint.description}
                onDismiss={tutorial.dismissPanelHint}
              />
            )}
            {tutorial.tutorialBuffRemainingSec > 0 && (
              <div className={styles.tutorialBuffIndicator}>
                Щит новичка: {tutorial.tutorialBuffRemainingSec} с
              </div>
            )}

            {menuOpen && (
              <SettingsMenu
                userEmail={user?.email ?? ""}
                musicVolume={musicVolume}
                sfxVolume={sfxVolume}
                onMusicVolumeChange={setMusicVolume}
                onSfxVolumeChange={setSfxVolume}
                onClose={() => setMenuOpen(false)}
                onContinue={() => setMenuOpen(false)}
                onExitGame={requestExitGame}
                onExitAndLogout={() => {
                  gameStore.getState().setExitThenLogout(true);
                  requestExitGame();
                }}
                exitCountdown={exitCountdown}
              />
            )}

            <ChatPanel
              scope={chat.chatScope}
              onScopeChange={chat.setChatScope}
              messages={chat.activeMessages}
              chatInput={chat.chatInput}
              onChatInputChange={chat.setChatInput}
              onSend={chat.sendChat}
              chatListRef={chat.chatListRef}
              chatInputRef={chat.chatInputRef}
              currentUserId={user?.id ?? null}
              privateThreads={chat.privateThreads}
              selectedPrivateUserId={chat.selectedPrivateUserId}
              setSelectedPrivateUserId={chat.setSelectedPrivateUserId}
              requestPrivateHistory={chat.requestPrivateHistory}
              pmTarget={chat.pmTarget}
              setPmTarget={chat.setPmTarget}
              enabledChats={chat.enabledChats}
              setEnabledChats={chat.setEnabledChats}
              chatPosition={chat.chatPosition}
              setChatPosition={chat.setChatPosition}
              chatSize={chat.chatSize}
              setChatSize={chat.setChatSize}
              chatOpacity={chat.chatOpacity}
              setChatOpacity={chat.setChatOpacity}
            />

            <PlayerPanel
              nickname={user?.nickname ?? null}
              playerLevel={playerLevel}
              exp={exp}
              expToNext={expToNext}
              expRatio={expRatio}
              resources={resources}
              skillSlots={skillSlots}
              skillLevels={player?.mutations?.skillLevels}
              skillCooldowns={skillCooldowns ?? {}}
              playerInSafeZone={playerInSafeZone}
              isDead={isDead}
              draggedSkillSlot={draggedSkillSlot}
              onDragStart={setDraggedSkillSlot}
              onDragEnd={() => setDraggedSkillSlot(null)}
              onSkillTrigger={triggerSkillSlot}
              onSetSkillSlots={setSkillSlots}
            />
          </div>
        )}

        {botsPanelOpen && isInGame && user?.isAdmin && devMode && (
          <BotsDevPanel onClose={() => setBotsPanelOpen(false)} />
        )}

        {evolutionPanelOpen && isInGame && user?.isAdmin && devMode && (
          <KeeperEvolutionPanel
            currentAppearance={keeperAppearance}
            onClose={() => setEvolutionPanelOpen(false)}
            onSave={(appearance) => {
              // TODO: сохранение на сервер
              console.log("Save appearance:", appearance);
              setEvolutionPanelOpen(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

