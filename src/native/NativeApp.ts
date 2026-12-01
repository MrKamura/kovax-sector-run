import { gameStore } from "@/store/gameStore";
import { SKILL_SLOT_COUNT } from "../../server/game/shared/skills";
import { ChatController } from "@/lib/chatController";
import { createSplashMachine } from "@/hooks/nativeSplash";
import { createIntroStoryMachine } from "@/hooks/nativeIntroStory";
import { createTutorialMachine } from "@/lib/tutorial";
import { attachSkillHotkeys } from "@/lib/skillHotkeys";
import { SpaceArenaHost } from "@/components/SpaceArenaHost";
import {
  AuthScreen,
  NicknameScreen,
  SplashScreen,
  IntroStoryOverlay,
  DeathOverlay,
  LevelUpOverlay,
  ExitOverlay,
  QuestCompleteOverlay,
  ControlHintsOverlay,
  PanelHintOverlay,
  SettingsMenu,
  ChatPanel,
  PlayerStatsPanel,
  QuestPanel,
  QuestButton,
  TournamentButton,
  MutationButton,
} from "@/components/nativeX";
import type { Component } from "@/components/nativeX/Component";

/**
 * Full native UI orchestrator (replaces App.tsx).
 */
export class NativeApp {
  private root: HTMLElement;
  private page: HTMLElement;
  private scene: HTMLElement;
  private screenHost: HTMLElement;
  private gameHost: HTMLElement | null = null;

  private unsubStore: (() => void) | null = null;
  private unsubChat: (() => void) | null = null;
  private unsubSplash: (() => void) | null = null;
  private unsubIntro: (() => void) | null = null;
  private unsubTutorial: (() => void) | null = null;
  private detachHotkeys: (() => void) | null = null;
  private levelUpTimer: number | null = null;

  private nicknameValue = "";
  private menuOpen = false;
  private showIntroAfterAuth = false;
  private justSubmittedAuth = false;
  private draggedSkillSlot: number | null = null;
  private chatStarted = false;
  private tutorialEntered = false;
  private arenaStarted = false;

  private chat = new ChatController();
  private splash = createSplashMachine();
  private intro = createIntroStoryMachine();
  private tutorial = createTutorialMachine();
  private arena: SpaceArenaHost | null = null;

  private activeScreen: Component | null = null;
  private hudMounted = false;
  private hudBits: {
    questPanel?: QuestPanel;
    questButton?: QuestButton;
    tournamentButton?: TournamentButton;
    mutationButton?: MutationButton;
    chatPanel?: ChatPanel;
    playerStats?: PlayerStatsPanel;
    settings?: SettingsMenu;
    death?: DeathOverlay;
    levelUp?: LevelUpOverlay;
    exit?: ExitOverlay;
    questComplete?: QuestCompleteOverlay;
    controlHints?: ControlHintsOverlay;
    panelHint?: PanelHintOverlay;
    menuButton?: HTMLButtonElement;
    resourcesBar?: HTMLElement;
    errorEl?: HTMLElement;
    huntBuffs?: HTMLElement;
    killFlash?: HTMLElement;
    tutorialBuff?: HTMLElement;
    topRight?: HTMLElement;
  } = {};

  constructor(root: HTMLElement) {
    console.log("[NativeApp] constructor() called with root:", root);
    this.root = root;
    this.page = document.createElement("div");
    this.page.className = "page";
    this.scene = document.createElement("div");
    this.scene.className = "sceneContainer";
    this.screenHost = document.createElement("div");
    this.screenHost.className = "nativeScreenHost";
    this.scene.appendChild(this.screenHost);
    this.page.appendChild(this.scene);
    this.root.appendChild(this.page);
    console.log("[NativeApp] DOM structure created");
  }

  start(): void {
    console.log("[NativeApp] start() called");
    void gameStore.getState().loadSession();
    this.unsubStore = gameStore.subscribe(() => this.sync());
    this.unsubSplash = this.splash.subscribe(() => this.sync());
    this.unsubIntro = this.intro.subscribe(() => this.sync());
    this.unsubTutorial = this.tutorial.subscribe(() => this.sync());
    this.detachHotkeys = attachSkillHotkeys(
      () =>
        this.isInGame() &&
        !this.menuOpen &&
        !this.tutorial.getState().tutorialActive
    );
    this.sync();
    console.log("[NativeApp] start() completed");
  }

  destroy(): void {
    this.unsubStore?.();
    this.unsubChat?.();
    this.unsubSplash?.();
    this.unsubIntro?.();
    this.unsubTutorial?.();
    this.detachHotkeys?.();
    if (this.levelUpTimer != null) window.clearTimeout(this.levelUpTimer);
    this.chat.stop();
    this.splash.destroy();
    this.intro.destroy();
    this.tutorial.destroy();
    this.teardownHud();
    this.clearScreen();
    this.arena?.destroy();
    this.root.innerHTML = "";
  }

  private isInGame(): boolean {
    const { user } = gameStore.getState();
    const result = !!user && !!user.nickname;
    console.log("[NativeApp] isInGame() - user:", user, "result:", result);
    return result;
  }

  private needsNickname(): boolean {
    const { user } = gameStore.getState();
    return !!user && !user.nickname;
  }

  private clearScreen(): void {
    this.activeScreen?.destroy();
    this.activeScreen = null;
    this.screenHost.innerHTML = "";
  }

  private sync(): void {
    console.log("[NativeApp] sync() called");
    const state = gameStore.getState();
    const { user, player, sessionReady, authLoading, authError } = state;
    console.log("[NativeApp] sync() - user:", user, "player:", player, "sessionReady:", sessionReady);

    if (user && this.justSubmittedAuth) {
      this.justSubmittedAuth = false;
      this.showIntroAfterAuth = true;
    }

    if (user?.id && !player) {
      void state.loadPlayer();
    }

    // Chat lifecycle
    const chatActive = this.isInGame();
    if (chatActive && !this.chatStarted) {
      this.chat.start(user?.id ?? null);
      this.unsubChat = this.chat.subscribe(() => this.syncChat());
      this.chatStarted = true;
    } else if (!chatActive && this.chatStarted) {
      this.chat.stop();
      this.unsubChat?.();
      this.unsubChat = null;
      this.chatStarted = false;
    }

    // Splash / intro machines
    const splashVisible =
      !!user && this.showIntroAfterAuth && !this.splash.getState().dismissed;
    if (splashVisible) this.splash.enter();
    else this.splash.leave();

    const introActive =
      !!user &&
      this.showIntroAfterAuth &&
      this.splash.getState().dismissed &&
      !this.intro.getState().dismissed;
    if (introActive) this.intro.enter(user?.shipChoice ?? null);
    else this.intro.leave();

    // Level-up auto dismiss
    if (state.levelUpCelebration && this.levelUpTimer == null) {
      this.levelUpTimer = window.setTimeout(() => {
        gameStore.getState().clearLevelUpCelebration();
        this.levelUpTimer = null;
      }, 6000);
    } else if (!state.levelUpCelebration && this.levelUpTimer != null) {
      window.clearTimeout(this.levelUpTimer);
      this.levelUpTimer = null;
    }

    // Auth
    if (sessionReady && !authLoading && !user) {
      this.teardownHud();
      this.mountAuth();
      console.log("[NativeApp] sync() - mounting auth screen");
      return;
    }

    // Nickname
    if (this.needsNickname()) {
      this.teardownHud();
      this.mountNickname();
      console.log("[NativeApp] sync() - mounting nickname screen");
      return;
    }

    // Splash → intro (post-auth flow)
    if (splashVisible) {
      this.teardownHud();
      this.mountSplash();
      console.log("[NativeApp] sync() - mounting splash screen");
      return;
    }
    if (introActive) {
      this.teardownHud();
      this.mountIntro();
      console.log("[NativeApp] sync() - mounting intro screen");
      return;
    }

    // In-game
    if (this.isInGame()) {
      console.log("[NativeApp] sync() - user is in game, calling mountGame()");
      if (!this.tutorialEntered) {
        this.tutorial.enterGame();
        this.tutorialEntered = true;
      }
      this.mountGame();
      this.syncHud();
      return;
    }

    // Waiting session
    if (!sessionReady || authLoading) {
      this.clearScreen();
    }
    console.log("[NativeApp] sync() - no screen mounted");
  }

  private destroyIf(ctor: new (...args: never[]) => Component): void {
    if (this.activeScreen instanceof ctor) {
      this.clearScreen();
    }
  }

  private mountAuth(): void {
    if (this.activeScreen instanceof AuthScreen) {
      (this.activeScreen as AuthScreen).setAuthLoading(
        gameStore.getState().authLoading
      );
      (this.activeScreen as AuthScreen).setAuthError(
        gameStore.getState().authError
      );
      return;
    }
    this.clearScreen();
    const screen = new AuthScreen(this.screenHost, {
      onLogin: async (email, password) => {
        this.justSubmittedAuth = true;
        await gameStore.getState().login(email, password);
      },
      onRegister: async (email, password) => {
        this.justSubmittedAuth = true;
        await gameStore.getState().register(email, password);
      },
      authLoading: gameStore.getState().authLoading,
      authError: gameStore.getState().authError,
    });
    this.activeScreen = screen;
  }

  private mountNickname(): void {
    if (this.activeScreen instanceof NicknameScreen) {
      (this.activeScreen as NicknameScreen).setOptions({
        nickname: this.nicknameValue,
        authLoading: gameStore.getState().authLoading,
        authError: gameStore.getState().authError,
      });
      return;
    }
    this.clearScreen();
    const screen = new NicknameScreen(this.screenHost, {
      nickname: this.nicknameValue,
      onNicknameChange: (v) => {
        this.nicknameValue = v;
      },
      onSave: () => void gameStore.getState().setNickname(this.nicknameValue),
      onLogout: () => void gameStore.getState().logout(),
      authLoading: gameStore.getState().authLoading,
      authError: gameStore.getState().authError,
    });
    this.activeScreen = screen;
  }

  private mountSplash(): void {
    const fading = this.splash.getState().fading;
    if (this.activeScreen instanceof SplashScreen) {
      (this.activeScreen as SplashScreen).setFading(fading);
      return;
    }
    // Splash is overlay — keep behind other screens by mounting into scene
    this.clearScreen();
    const screen = new SplashScreen(this.screenHost, fading, () =>
      this.splash.handleFadeEnd()
    );
    this.activeScreen = screen;
  }

  private mountIntro(): void {
    const st = this.intro.getState();
    if (this.activeScreen instanceof IntroStoryOverlay) {
      (this.activeScreen as IntroStoryOverlay).setCharsShown(st.chars);
      (this.activeScreen as IntroStoryOverlay).setCanProceed(st.canProceed);
      return;
    }
    this.clearScreen();
    const screen = new IntroStoryOverlay(this.screenHost, {
      charsShown: st.chars,
      canProceed: st.canProceed,
      onProceed: () => this.intro.dismiss(),
      onSkip: () => this.intro.skipToEnd(),
    });
    this.activeScreen = screen;
  }

  private mountGame(): void {
    console.log("[NativeApp] mountGame() called");
    this.clearScreen();
    if (!this.gameHost) {
      this.gameHost = document.createElement("div");
      this.gameHost.className = "sceneWrapper";
      this.scene.appendChild(this.gameHost);
      console.log("[NativeApp] gameHost created and appended to scene");
    }

    if (!this.arena) {
      this.arena = new SpaceArenaHost(this.gameHost);
      console.log("[NativeApp] SpaceArenaHost created");
    }
    if (!this.arenaStarted) {
      this.arenaStarted = true;
      console.log("[NativeApp] Calling arena.start()");
      void this.arena.start();
    }

    if (!this.hudMounted) this.buildHud();
  }

  private teardownHud(): void {
    if (!this.hudMounted) return;
    Object.values(this.hudBits).forEach((bit) => {
      if (bit && typeof (bit as Component).destroy === "function") {
        (bit as Component).destroy();
      }
    });
    this.hudBits = {};
    this.hudMounted = false;
    this.arena?.destroy();
    this.arena = null;
    this.arenaStarted = false;
    this.gameHost?.remove();
    this.gameHost = null;
    this.tutorialEntered = false;
  }

  private buildHud(): void {
    if (!this.gameHost) return;
    this.hudMounted = true;

    this.hudBits.questPanel = new QuestPanel(this.gameHost, {
      container: this.gameHost,
    });

    const hud = document.createElement("div");
    hud.className = "hud";
    this.gameHost.appendChild(hud);

    const topRight = document.createElement("div");
    topRight.className = "topRightControls";
    hud.appendChild(topRight);
    this.hudBits.topRight = topRight;

    const menuButton = document.createElement("button");
    menuButton.type = "button";
    menuButton.className = "menuButton";
    menuButton.textContent = "Меню";
    menuButton.addEventListener("click", () => {
      this.menuOpen = true;
      this.syncHud();
    });
    topRight.appendChild(menuButton);
    this.hudBits.menuButton = menuButton;

    this.hudBits.tournamentButton = new TournamentButton(topRight);
    this.hudBits.questButton = new QuestButton(topRight);
    this.hudBits.mutationButton = new MutationButton(topRight);

    const huntBuffs = document.createElement("div");
    huntBuffs.className = "huntBuffs";
    topRight.appendChild(huntBuffs);
    this.hudBits.huntBuffs = huntBuffs;

    const killFlash = document.createElement("div");
    killFlash.className = "sectorKillFlash";
    killFlash.style.display = "none";
    hud.appendChild(killFlash);
    this.hudBits.killFlash = killFlash;

    const resourcesBar = document.createElement("div");
    resourcesBar.className = "resourcesBar";
    hud.appendChild(resourcesBar);
    this.hudBits.resourcesBar = resourcesBar;

    const errorEl = document.createElement("p");
    errorEl.className = "error";
    errorEl.style.display = "none";
    hud.appendChild(errorEl);
    this.hudBits.errorEl = errorEl;

    const tutorialBuff = document.createElement("div");
    tutorialBuff.className = "tutorialBuffIndicator";
    tutorialBuff.style.display = "none";
    this.gameHost.appendChild(tutorialBuff);
    this.hudBits.tutorialBuff = tutorialBuff;

    this.hudBits.playerStats = new PlayerStatsPanel(this.gameHost, {
      onDragStart: (i) => {
        this.draggedSkillSlot = i;
        this.syncHud();
      },
      onDragEnd: () => {
        this.draggedSkillSlot = null;
        this.syncHud();
      },
      onSkillTrigger: (i) => void gameStore.getState().triggerSkillSlot(i),
      onSetSkillSlots: (slots) => void gameStore.getState().setSkillSlots(slots),
    });

    this.hudBits.chatPanel = new ChatPanel(this.gameHost, {
      onScopeChange: (s) => this.chat.setChatScope(s),
      onChatInputChange: (v) => this.chat.setChatInput(v),
      onSend: (privateTargetUserId, textOverride) =>
        this.chat.sendChat(privateTargetUserId, textOverride),
      setSelectedPrivateUserId: (id) => this.chat.setSelectedPrivateUserId(id),
      setPmTarget: (v) => this.chat.setPmTarget(v),
      setChatPosition: (pos) => this.chat.setChatPosition(pos),
      setChatSize: (size) => this.chat.setChatSize(size),
      setChatOpacity: (o) => this.chat.setChatOpacity(o),
    });

    this.syncHud();
  }

  private syncChat(): void {
    const panel = this.hudBits.chatPanel;
    if (!panel) return;
    const userId = gameStore.getState().user?.id ?? null;
    panel.setOptions({
      scope: this.chat.chatScope,
      messages: this.chat.activeMessages.map((m) => ({
        id: Number(m.id) || 0,
        userId: m.userId,
        nickname: m.nickname,
        text: m.text,
        scope: (m.scope ?? "sector") as
          | "sector"
          | "global"
          | "private"
          | "system",
        timestamp: m.createdAt,
      })),
      chatInput: this.chat.chatInput,
      currentUserId: userId,
      privateThreads: Object.fromEntries(
        Object.entries(this.chat.privateThreads).map(([k, msgs]) => [
          Number(k),
          msgs.map((m) => ({
            id: Number(m.id) || 0,
            userId: m.userId,
            nickname: m.nickname,
            text: m.text,
            scope: "private" as const,
            timestamp: m.createdAt,
          })),
        ])
      ),
      selectedPrivateUserId: this.chat.selectedPrivateUserId,
      pmTarget: this.chat.pmTarget,
      enabledChats: this.chat.enabledChats,
      chatPosition: this.chat.chatPosition,
      chatSize: this.chat.chatSize,
      chatOpacity: this.chat.chatOpacity,
    });
  }

  private syncHud(): void {
    console.log("[NativeApp] syncHud() called");
    if (!this.hudMounted || !this.gameHost) return;
    const state = gameStore.getState();
    const { user, player, deathInfo, vengeance, hunted, sectorKillFlash } =
      state;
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
    const tut = this.tutorial.getState();
    const paused = this.menuOpen || tut.tutorialActive;
    this.arena?.setPaused(paused);
    console.log("[NativeApp] syncHud() - paused:", paused, "isDead:", isDead);

    this.gameHost.classList.toggle("deadScene", isDead);
    this.gameHost.classList.toggle("lowHealthScene", !!state.lowHealthActive);

    if (this.hudBits.resourcesBar) {
      this.hudBits.resourcesBar.innerHTML = `
        <span>Энергия: ${resources.scrap} / ${10 + Math.max(0, playerLevel - 1) * 3}</span>
        <span>Токены: ${resources.tokens}</span>`;
    }
    if (this.hudBits.errorEl) {
      if (state.error) {
        this.hudBits.errorEl.textContent = state.error;
        this.hudBits.errorEl.style.display = "";
      } else {
        this.hudBits.errorEl.style.display = "none";
      }
    }

    // Hunt buffs
    if (this.hudBits.huntBuffs) {
      let html = "";
      if (vengeance && vengeance.expiresAt > Date.now()) {
        html += `<div class="vengeanceBuff" aria-label="Hunting">
          <span class="vengeanceIcon" title="Hunting">⚔</span>
          <div class="vengeanceDetails">
            <span class="vengeanceTarget">Hunting: ${vengeance.targetNickname}</span>
            <span class="vengeanceSector">${vengeance.targetSectorName ?? "—"}</span>
            <span class="vengeanceBonus">+15% damage vs this player</span>
            <span class="vengeanceTime">${Math.max(0, Math.ceil((vengeance.expiresAt - Date.now()) / 1000))}s</span>
          </div>
        </div>`;
      } else if (hunted && hunted.expiresAt > Date.now()) {
        html += `<div class="huntedBuff" aria-label="Being hunted">
          <span class="huntedIcon" title="Being hunted">🎯</span>
          <div class="huntedDetails">
            <span class="huntedName">Hunted by: ${hunted.hunterNickname}</span>
            <span class="huntedTime">${Math.max(0, Math.ceil((hunted.expiresAt - Date.now()) / 1000))}s</span>
          </div>
        </div>`;
      }
      this.hudBits.huntBuffs.innerHTML = html;
    }

    if (this.hudBits.killFlash) {
      if (sectorKillFlash) {
        this.hudBits.killFlash.style.display = "";
        this.hudBits.killFlash.textContent = `${sectorKillFlash.killerName} killed ${sectorKillFlash.victimName}`;
      } else {
        this.hudBits.killFlash.style.display = "none";
      }
    }

    this.hudBits.playerStats?.setOptions({
      nickname: user?.nickname ?? null,
      playerLevel,
      exp,
      expToNext,
      expRatio,
      resources,
      skillSlots,
      skillLevels: player?.mutations?.skillLevels,
      skillCooldowns: state.skillCooldowns ?? {},
      playerInSafeZone: state.playerInSafeZone,
      isDead,
      draggedSkillSlot: this.draggedSkillSlot,
    });

    this.syncChat();

    // Death
    if (isDead) {
      if (!this.hudBits.death) {
        this.hudBits.death = new DeathOverlay(this.gameHost, {
          killedBy: deathInfo?.killedBy ?? "",
          killedByUserId: deathInfo?.killedByUserId,
          lostTokens: deathInfo?.lostTokens ?? 0,
          lostExp: deathInfo?.lostExp ?? 0,
          expPercent: deathInfo?.expPercent,
          tokenPercent: deathInfo?.tokenPercent,
          onRespawn: () => void gameStore.getState().requestRespawn(),
          onRespawnVengeance: (id) =>
            void gameStore.getState().requestRespawnVengeance(id),
        });
      }
    } else if (this.hudBits.death) {
      this.hudBits.death.destroy();
      this.hudBits.death = undefined;
    }

    // Quest complete
    if (state.questCompleteReward) {
      if (!this.hudBits.questComplete) {
        const reward = state.questCompleteReward;
        this.hudBits.questComplete = new QuestCompleteOverlay(this.gameHost, {
          rewardExp: reward.exp,
          rewardTokens: reward.tokens,
          onClose: () => {
            gameStore.getState().setQuestCompleteReward(null);
            this.hudBits.questComplete?.destroy();
            this.hudBits.questComplete = undefined;
          },
        });
      }
    } else if (this.hudBits.questComplete) {
      this.hudBits.questComplete.destroy();
      this.hudBits.questComplete = undefined;
    }

    // Level up
    if (state.levelUpCelebration) {
      if (!this.hudBits.levelUp) {
        this.hudBits.levelUp = new LevelUpOverlay(this.gameHost, {
          level: state.levelUpCelebration.level,
          onDismiss: () => gameStore.getState().clearLevelUpCelebration(),
        });
      }
    } else if (this.hudBits.levelUp) {
      this.hudBits.levelUp.destroy();
      this.hudBits.levelUp = undefined;
    }

    // Exit
    if (state.exitCountdown !== null) {
      if (!this.hudBits.exit) {
        this.hudBits.exit = new ExitOverlay(this.gameHost, {
          countdown: state.exitCountdown,
        });
      } else {
        this.hudBits.exit.setCountdown(state.exitCountdown);
      }
    } else if (this.hudBits.exit) {
      this.hudBits.exit.destroy();
      this.hudBits.exit = undefined;
    }

    // Tutorial
    if (tut.showControlHints) {
      if (!this.hudBits.controlHints) {
        this.hudBits.controlHints = new ControlHintsOverlay(this.gameHost, {
          onDismiss: () => this.tutorial.dismissControlHints(),
        });
      }
    } else if (this.hudBits.controlHints) {
      this.hudBits.controlHints.destroy();
      this.hudBits.controlHints = undefined;
    }

    if (tut.showPanelHint) {
      if (!this.hudBits.panelHint) {
        this.hudBits.panelHint = new PanelHintOverlay(this.gameHost, {
          title: tut.showPanelHint.title,
          description: tut.showPanelHint.description,
          onDismiss: () => this.tutorial.dismissPanelHint(),
        });
      }
    } else if (this.hudBits.panelHint) {
      this.hudBits.panelHint.destroy();
      this.hudBits.panelHint = undefined;
    }

    if (this.hudBits.tutorialBuff) {
      if (tut.tutorialBuffRemainingSec > 0) {
        this.hudBits.tutorialBuff.style.display = "";
        this.hudBits.tutorialBuff.textContent = `Щит новичка: ${tut.tutorialBuffRemainingSec} с`;
      } else {
        this.hudBits.tutorialBuff.style.display = "none";
      }
    }

    // Settings menu
    if (this.menuOpen) {
      if (!this.hudBits.settings) {
        this.hudBits.settings = new SettingsMenu(this.gameHost, {
          userEmail: user?.email ?? "",
          musicVolume: state.musicVolume,
          sfxVolume: state.sfxVolume,
          onMusicVolumeChange: (v) => gameStore.getState().setMusicVolume(v),
          onSfxVolumeChange: (v) => gameStore.getState().setSfxVolume(v),
          onClose: () => {
            this.menuOpen = false;
            this.hudBits.settings?.destroy();
            this.hudBits.settings = undefined;
            this.syncHud();
          },
          onContinue: () => {
            this.menuOpen = false;
            this.hudBits.settings?.destroy();
            this.hudBits.settings = undefined;
            this.syncHud();
          },
          onExitGame: () => gameStore.getState().requestExitGame(),
          onExitAndLogout: () => {
            gameStore.getState().setExitThenLogout(true);
            gameStore.getState().requestExitGame();
          },
          exitCountdown: state.exitCountdown,
        });
      } else {
        this.hudBits.settings.setOptions({
          musicVolume: state.musicVolume,
          sfxVolume: state.sfxVolume,
          exitCountdown: state.exitCountdown,
        });
      }
    } else if (this.hudBits.settings) {
      this.hudBits.settings.destroy();
      this.hudBits.settings = undefined;
    }
  }
}

export function startNativeApp(root = document.getElementById("root")): NativeApp {
  console.log("[NativeApp] startNativeApp() called");
  console.log("[NativeApp] root element:", root);
  if (!root) throw new Error("Root element #root not found");
  const app = new NativeApp(root);
  console.log("[NativeApp] NativeApp instance created");
  app.start();
  console.log("[NativeApp] app.start() called");
  return app;
}
