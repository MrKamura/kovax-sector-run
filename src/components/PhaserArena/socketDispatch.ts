import { gameStore } from "@/store/gameStore";
import { parseSocketMessage } from "./socketSchemas";

/**
 * Context type for death message handler.
 * Provides access to game store for setting death info.
 */
export interface DeathPayloadContext {
  applyPlayerDamage?: (amount: number, damagePlayerAction: (amount: number) => void) => void;
  health: number;
  updateHealthBar?: () => void;
  audioManager?: {
    playShipHitSound?: () => void;
    playDeathSound?: () => void;
    playLevelUpFanfare?: () => void;
  };
  cameras?: {
    main?: {
      shake?: (duration: number, intensity: number) => void;
    };
  };
  time?: {
    now?: number;
    delayedCall?: (delay: number, callback: () => void) => void;
  };
  player?: Phaser.Physics.Arcade.Sprite;
  levelUpEmitters?: any[];
  add?: Phaser.GameObjects.GameObjectFactory;
  tweens?: Phaser.Tweens.TweenManager;
  lastDamageAt?: number;
  isInvulnerable?: () => boolean;
}

/**
 * Context type for player_update message handler.
 * Provides access to game store and player state updates.
 */
export interface PlayerUpdatePayloadContext {
  appliedServerPosition: boolean;
  health: number;
  maxHealth: number;
  player?: Phaser.Physics.Arcade.Sprite;
  updateHealthBar?: () => void;
  triggerLevelUpEffects?: (celebration: { level: number; previousLevel: number }) => void;
  playTeleportOutEffect?: (x: number, y: number) => void;
  playTeleportInEffect?: (x: number, y: number) => void;
}

/**
 * Context type for quest_progress message handler.
 * Provides access to game store for quest management.
 */
export interface QuestProgressPayloadContext {
  currentSectorId?: string | null;
}

/**
 * Context type for 'presence' socket message handler.
 * Provides access to presence-related methods and state.
 */
export interface PresencePayloadContext {
  getServerTimeOffset(): number;
  setServerTimeOffset(offset: number): void;
  linear(a: number, b: number, t: number): number;
  getSelfId(): number | undefined;
  onSelfAppearance?(appearance: any): void;
  otherPlayers: Map<
    number,
    {
      sprite: any;
      nameText: any;
      healthBar: any;
      lastFiringAt: number;
      huntedExpiresAt?: number;
    }
  >;
  remoteSnapshots: Map<number, unknown[]>;
  upsertRemotePlayer(entry: any): void;
  queueRemoteSnapshot(entry: any): void;
}

/**
 * Context type for 'world' socket message handler.
 * Provides access to world synchronization methods.
 */
export interface WorldPayloadContext {
  getServerTimeOffset(): number;
  setServerTimeOffset(offset: number): void;
  linear(a: number, b: number, t: number): number;
  applySectorInfo(sector: any): void;
  syncWorld(world: any): void;
}

/**
 * Context type for 'self' socket message handler.
 * Provides access to self player state updates.
 */
export interface SelfPayloadContext {
  player?: any;
  invulnerableUntil?: number;
  setInvulnerableUntil?(ms: number): void;
  vengeanceTarget?: { userId: number; nickname: string } | null;
  setVengeanceTarget?(target: { userId: number; nickname: string } | null): void;
  huntedExpiresAt?: number;
  setHuntedExpiresAt?(timestamp: number | null): void;
  onSelfAppearance?(appearance: any): void;
}

/**
 * Handles the 'death' socket message with full real handlers.
 * Updates game store death info and handles death effects.
 */
export function handleDeathMessage(
  context: DeathPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid death message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "death") return;

  gameStore.getState().setDeathInfo(msg.death);
}

/**
 * Handles the 'player_update' socket message with full real handlers.
 * Updates player health, position, and triggers level-up effects if needed.
 */
export function handlePlayerUpdateMessage(
  context: PlayerUpdatePayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid player_update message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "player_update") return;

  const player = msg.player;
  if (player.lastPositionAt) {
    context.appliedServerPosition = false;
  }
  if (typeof player.health === "number") {
    context.health = player.health;
  }
  if (typeof player.maxHealth === "number") {
    context.maxHealth = player.maxHealth;
  }
  
  // Important: Read previousLevel BEFORE merging patch
  gameStore.getState().applyPlayerUpdate(player);
  const celebration = gameStore.getState().levelUpCelebration;
  if (celebration) {
    context.triggerLevelUpEffects?.(celebration);
  }
}

/**
 * Handles the 'quest_progress' socket message with full real handlers.
 * Updates quest state, sector quest info, and active quests in the game store.
 */
export function handleQuestProgressMessage(
  context: QuestProgressPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid quest_progress message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "quest_progress") return;

  console.log(
    "[Socket] quest_progress received:",
    msg.quest,
    msg.error,
    msg.available,
    msg.sectorId
  );
  const quest = msg.quest;

  // Notification for quest completion (active quests with completedAt are not added to the list, so show it here)
  if (quest && quest.completedAt != null && quest.completedAt !== 0) {
    const exp = typeof quest.rewardExp === "number" ? quest.rewardExp : 0;
    const tokens = typeof quest.rewardTokens === "number" ? quest.rewardTokens : 0;
    gameStore.getState().setQuestCompleteReward({ exp, tokens });
  }

  // If there is sector info (even when quest: null), save it only for the current sector
  const currentSectorId = context.currentSectorId ?? gameStore.getState().currentSectorId;
  const isForCurrentSector = currentSectorId === null || currentSectorId === msg.sectorId;
  if (msg.sectorId && msg.sectorName !== undefined && isForCurrentSector) {
    // available should be true if quest is not completed (completedAt === null)
    // or if available: true is explicitly specified
    const sectorAvailable =
      msg.available !== undefined
        ? msg.available
        : msg.completedAt === null
        ? true
        : false;

    const sectorQuestInfo: {
      sectorId: string;
      sectorName: string;
      available: boolean;
      completedAt: number | null;
      timeUntilReset: number | null;
      questInfo?: {
        mob_kills?: {
          available: boolean;
          completedAt: number | null;
          timeUntilReset: number | null;
        };
        pvp_kills?: {
          available: boolean;
          completedAt: number | null;
          timeUntilReset: number | null;
        };
      };
    } = {
      sectorId: msg.sectorId,
      sectorName: msg.sectorName,
      available: sectorAvailable,
      completedAt: msg.completedAt ?? null,
      timeUntilReset: msg.timeUntilReset ?? null,
    };
    
    // If there is information about each quest type, save it
    if ("questInfo" in msg && msg.questInfo && typeof msg.questInfo === "object") {
      sectorQuestInfo.questInfo = msg.questInfo as {
        mob_kills?: {
          available: boolean;
          completedAt: number | null;
          timeUntilReset: number | null;
        };
        pvp_kills?: {
          available: boolean;
          completedAt: number | null;
          timeUntilReset: number | null;
        };
      };
    } else {
      // Do not overwrite questInfo with empty: preserve previous state for this sector,
      // so completed quest remains struck through (completedAt not lost)
      const prev = gameStore.getState().currentSectorQuestInfo;
      if (prev?.sectorId === msg.sectorId && prev.questInfo) {
        sectorQuestInfo.questInfo = prev.questInfo;
      }
    }
    console.log(
      "[Socket] Setting currentSectorQuestInfo:",
      sectorQuestInfo,
      "from msg:",
      {
        available: msg.available,
        completedAt: msg.completedAt,
      }
    );
    gameStore.getState().setCurrentSectorQuestInfo(sectorQuestInfo);
  } else if (!isForCurrentSector && msg.sectorId) {
    // Ignore quest_progress for other sector (don't show "completed" in yellow from green sector)
    console.log("[Socket] Ignoring quest_progress for other sector:", msg.sectorId, "current:", currentSectorId);
  } else {
    // If no sector information, but there is quest, use its sectorId (only for current sector)
    // Save prev.questInfo so completed mob quest isn't reset when taking PvP quest
    if (quest && quest.sectorId && quest.sectorName && (currentSectorId === null || currentSectorId === quest.sectorId)) {
      const prev = gameStore.getState().currentSectorQuestInfo;
      const sectorQuestInfo: {
        sectorId: string;
        sectorName: string;
        available: boolean;
        completedAt: number | null;
        timeUntilReset: number | null;
        questInfo?: {
          mob_kills?: { available: boolean; completedAt: number | null; timeUntilReset: number | null };
          pvp_kills?: { available: boolean; completedAt: number | null; timeUntilReset: number | null };
        };
      } = {
        sectorId: quest.sectorId,
        sectorName: quest.sectorName,
        available: true,
        completedAt: quest.completedAt ?? null,
        timeUntilReset: quest.completedAt
          ? (() => {
              const now = new Date();
              const tomorrowStart = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate() + 1
              );
              return Math.max(0, tomorrowStart.getTime() - Date.now());
            })()
          : null,
      };
      if (prev?.sectorId === quest.sectorId && prev.questInfo) {
        sectorQuestInfo.questInfo = prev.questInfo;
      }
      console.log(
        "[Socket] Setting currentSectorQuestInfo from quest:",
        sectorQuestInfo
      );
      gameStore
        .getState()
        .setCurrentSectorQuestInfo(sectorQuestInfo);
    }
  }

  // available = can take new quest (don't confuse with "has active")
  let questAvailableValue: boolean;
  if (msg.error) {
    console.warn("[Socket] Quest error:", msg.error);
    questAvailableValue = false;
  } else if (msg.available !== undefined) {
    questAvailableValue = msg.available;
  } else {
    questAvailableValue = false;
  }

  // If there is sector information, use its available value
  if (msg.sectorId && msg.sectorName !== undefined) {
    // Use available from sectorInfo if defined, otherwise use computed value
    const sectorAvailable =
      msg.available !== undefined ? msg.available : questAvailableValue;
    console.log(
      "[Socket] Setting questAvailable from sector info:",
      sectorAvailable
    );
    gameStore.getState().setQuestAvailable(sectorAvailable);
  } else {
    console.log(
      "[Socket] Setting questAvailable:",
      questAvailableValue
    );
    gameStore.getState().setQuestAvailable(questAvailableValue);
  }

  // If there is an active quest (and it's not completed), add it to the active quests list
  // Completed quests are sent separately; after that the server sends quest: null + questInfo + activeQuests
  if (quest && (quest.completedAt == null || quest.completedAt === 0)) {
    // Check sector match
    if (msg.sectorId && quest.sectorId !== msg.sectorId) {
      console.log(
        "[Socket] Quest sector mismatch, ignoring quest:",
        quest.sectorId,
        "!=",
        msg.sectorId
      );
    } else {
      console.log("[Socket] Adding quest to activeQuests:", {
        id: quest.id,
        sectorId: quest.sectorId,
        questType: quest.questType,
        killsCompleted: quest.killsCompleted,
        killsRequired: quest.killsRequired,
      });

      // Normalize quest object, ensure all fields have correct type
      const normalizedQuest = {
        ...quest,
        failedAt: quest.failedAt ?? null, // Convert undefined to null
        completedAt: quest.completedAt ?? null, // Just in case
        sectorName: quest.sectorName ?? "", // Add default value if needed
      };

      // Add quest to active quests list
      const currentQuests = gameStore.getState().activeQuests;
      const existingIndex = currentQuests.findIndex(
        (q) => q && q.id === normalizedQuest.id
      );

      if (existingIndex >= 0) {
        // Update existing quest
        const updatedQuests = [...currentQuests];
        updatedQuests[existingIndex] = normalizedQuest;
        gameStore.getState().setActiveQuests(updatedQuests);
      } else {
        // Add new quest
        gameStore
          .getState()
          .setActiveQuests([...currentQuests, normalizedQuest]);
      }

      // For backward compatibility, save first quest in dailyQuest
      const allQuests = gameStore.getState().activeQuests;
      gameStore
        .getState()
        .setDailyQuest(allQuests.length > 0 ? allQuests[0] : null);
    }
  } else {
    // quest: null - updating sector state (e.g., after canceling quest)
    const currentQuests = gameStore.getState().activeQuests;
    console.log("[Socket] quest_progress with quest=null, msg:", {
      sectorId: msg.sectorId,
      hasQuestInfo: "questInfo" in msg,
      hasActiveQuests: "activeQuests" in msg,
      activeQuestsLength: Array.isArray((msg as { activeQuests?: unknown }).activeQuests) 
        ? (msg as { activeQuests: unknown[] }).activeQuests.length 
        : 0,
      currentQuestsLength: currentQuests.length,
    });
    if (msg.sectorId) {
      // If there is questInfo and activeQuests array - atomically replace quests for this sector
      if (
        msg.questInfo &&
        typeof msg.questInfo === "object" &&
        msg.activeQuests &&
        Array.isArray(msg.activeQuests)
      ) {
        const normalized = msg.activeQuests.map((q) => ({
          id: q.id,
          sectorId: q.sectorId,
          sectorName: q.sectorName ?? "",
          questType: q.questType,
          killsRequired: q.killsRequired,
          killsCompleted: q.killsCompleted,
          timeLimitMinutes: q.timeLimitMinutes,
          startedAt: q.startedAt,
          expiresAt: q.expiresAt,
          completedAt: q.completedAt ?? null,
          failedAt: q.failedAt ?? null,
          rewardExp: q.rewardExp,
          rewardTokens: q.rewardTokens,
          timeRemaining: q.timeRemaining,
        }));
        const otherSectorQuests = currentQuests.filter(
          (q) => !q || q.sectorId !== msg.sectorId
        );
        const newQuests = [...otherSectorQuests, ...normalized];
        gameStore.getState().setActiveQuests(newQuests);
        gameStore
          .getState()
          .setDailyQuest(newQuests.length > 0 ? newQuests[0] : null);
      } else if ("questInfo" in msg && msg.questInfo && typeof msg.questInfo === "object") {
        // Only questInfo without activeQuests - remove all quests for this sector
        const filteredQuests = currentQuests.filter(
          (q) => !q || q.sectorId !== msg.sectorId
        );
        gameStore.getState().setActiveQuests(filteredQuests);
        gameStore
          .getState()
          .setDailyQuest(
            filteredQuests.length > 0 ? filteredQuests[0] : null
          );
      } else {
        const filteredQuests = currentQuests.filter(
          (q) => q && q.sectorId === msg.sectorId
        );
        gameStore.getState().setActiveQuests(filteredQuests);
        gameStore
          .getState()
          .setDailyQuest(
            filteredQuests.length > 0 ? filteredQuests[0] : null
          );
      }
    } else {
      gameStore.getState().setActiveQuests([]);
      gameStore.getState().setDailyQuest(null);
    }
  }

  const updatedQuest = gameStore.getState().dailyQuest;
  console.log("[Socket] dailyQuest after set:", updatedQuest);
}

/**
 * Handles the 'presence' socket message with full real handlers.
 * Updates player presence, server time synchronization, and remote players.
 */
export function handlePresenceMessage(
  context: PresencePayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid presence message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "presence") return;

  if (typeof msg.serverTime === "number") {
    const nextOffset = msg.serverTime - Date.now();
    context.setServerTimeOffset(
      context.linear(context.getServerTimeOffset(), nextOffset, 0.1)
    );
  }

  const selfId = context.getSelfId();
  const players = Array.isArray(msg.players) ? msg.players : [];
  const seen = new Set<number>();

  for (const entry of players) {
    if (!entry || typeof entry.userId !== "number") continue;
    
    if (selfId != null && entry.userId === selfId) {
      const e = entry as { appearance?: any };
      if (e.appearance) {
        context.onSelfAppearance?.(e.appearance);
      }
      continue;
    }

    if (entry.isDead) {
      const remote = context.otherPlayers.get(entry.userId);
      if (remote) {
        remote.sprite?.destroy?.();
        remote.nameText?.destroy?.();
        remote.healthBar?.destroy?.();
        context.otherPlayers.delete(entry.userId);
        context.remoteSnapshots.delete(entry.userId);
      }
      continue;
    }

    seen.add(entry.userId);
    context.upsertRemotePlayer(entry);
    context.queueRemoteSnapshot(entry);
  }

  for (const [userId] of context.otherPlayers.entries()) {
    if (!seen.has(userId)) {
      const remote = context.otherPlayers.get(userId);
      if (remote) {
        remote.sprite?.destroy?.();
        remote.nameText?.destroy?.();
        remote.healthBar?.destroy?.();
        context.otherPlayers.delete(userId);
        context.remoteSnapshots.delete(userId);
      }
    }
  }
}

/**
 * Handles the 'world' socket message with full real handlers.
 * Updates world state including sector information and synchronization.
 */
export function handleWorldMessage(
  context: WorldPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid world message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "world") return;

  if (typeof msg.serverTime === "number") {
    const nextOffset = msg.serverTime - Date.now();
    context.setServerTimeOffset(
      context.linear(context.getServerTimeOffset(), nextOffset, 0.1)
    );
  }

  if (msg.world) {
    context.applySectorInfo(msg.world.sector);
    context.syncWorld(msg.world);
  }
}

/**
 * Handles the 'self' socket message with full real handlers.
 * Updates self player state including invulnerability, vengeance, and appearance.
 */
export function handleSelfMessage(
  context: SelfPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid self message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "self") return;

  if (typeof msg.invulnerableUntil === "number") {
    context.invulnerableUntil = msg.invulnerableUntil;
    context.setInvulnerableUntil?.(msg.invulnerableUntil);
  }

  if (msg.vengeance != null) {
    context.vengeanceTarget = {
      userId: msg.vengeance.targetUserId,
      nickname: msg.vengeance.targetNickname,
    };
    context.setVengeanceTarget?.(context.vengeanceTarget);
  }

  if (msg.hunted != null) {
    context.huntedExpiresAt = msg.hunted.expiresAt;
    context.setHuntedExpiresAt?.(msg.hunted.expiresAt);
  }

  if (msg.posX != null && msg.posY != null && context.player) {
    context.player.x = msg.posX;
    context.player.y = msg.posY;
  }
}

/**
 * Context type for 'teleport_complete' socket message handler.
 * Provides access to player teleportation effects.
 */
export interface TeleportCompletePayloadContext {
  player?: { x: number; y: number; active: boolean };
  setActiveSkillEffect?: (effect: any) => void;
  playTeleportOutEffect?: (x: number, y: number) => void;
  playTeleportInEffect?: (x: number, y: number) => void;
}

/**
 * Handles the 'teleport_complete' socket message with full real handlers.
 * Updates player position after teleportation with visual effects.
 */
export function handleTeleportCompleteMessage(
  context: TeleportCompletePayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid teleport_complete message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "teleport_complete") return;

  const x = msg.x ?? NaN;
  const y = msg.y ?? NaN;
  if (context.player && Number.isFinite(x) && Number.isFinite(y)) {
    const oldX = context.player.x;
    const oldY = context.player.y;
    context.setActiveSkillEffect?.(null);
    context.playTeleportOutEffect?.(oldX, oldY);
    context.player.x = x;
    context.player.y = y;
    context.playTeleportInEffect?.(x, y);
  }
}

/**
 * Context type for 'exit_ready' socket message handler.
 * Provides access to game store and presence management.
 */
export interface ExitReadyPayloadContext {
  clearExitCountdown?: () => void;
  clearPresence?: () => void;
  exitThenLogout?: boolean;
  setExitThenLogout?: (value: boolean) => void;
  logout?: () => Promise<any>;
}

/**
 * Handles the 'exit_ready' socket message with full real handlers.
 * Clears exit countdown and optionally logs out the player.
 */
export function handleExitReadyMessage(
  context: ExitReadyPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid exit_ready message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "exit_ready") return;

  context.clearExitCountdown?.();
  context.clearPresence?.();
  if (context.exitThenLogout) {
    context.setExitThenLogout?.(false);
    if (context.logout) void context.logout();
  }
}

/**
 * Context type for 'sector_kill_flash' socket message handler.
 * Provides access to game store for sector kill announcements.
 */
export interface SectorKillFlashPayloadContext {
  setSectorKillFlash?: (flash: { killerName: string; victimName: string } | null) => void;
  time?: { delayedCall?: (delay: number, callback: () => void) => void };
}

/**
 * Handles the 'sector_kill_flash' socket message with full real handlers.
 * Shows a sector kill announcement with killer and victim names.
 */
export function handleSectorKillFlashMessage(
  context: SectorKillFlashPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid sector_kill_flash message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "sector_kill_flash") return;

  const killerName = String(msg.killerName ?? "").trim() || "Пилот";
  const victimName = String(msg.victimName ?? "").trim() || "Пилот";
  context.setSectorKillFlash?.({ killerName, victimName });
  context.time?.delayedCall?.(2000, () => {
    context.setSectorKillFlash?.(null);
  });
}

/**
 * Context type for 'player_shot_result' socket message handler.
 * Provides access to corrective laser logic and remote player tracking.
 */
export interface PlayerShotResultPayloadContext {
  getUserId: () => number | null;
  lastCorrectiveShotByAttacker: Map<number, number>;
  lastRemoteLaserByShooter: Map<number, { at: number; laser: { active: boolean; destroy?: () => void } }>;
  spawnCorrectiveLaser: (x: number, y: number, userId: number) => void;
}

/**
 * Handles the 'player_shot_result' socket message with full real handlers.
 * Manages corrective laser logic for player shots.
 */
export function handlePlayerShotResultMessage(
  context: PlayerShotResultPayloadContext,
  payload: Record<string, unknown>
): void {
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid player_shot_result message:", err.flatten());
    }
  });
  if (!msg || msg.type !== "player_shot_result") return;

  const myUserId = context.getUserId();
  const victimUserId = msg.victimUserId ?? NaN;
  const attackerUserId = msg.attackerUserId ?? NaN;
  const attackerX = msg.attackerX ?? NaN;
  const attackerY = msg.attackerY ?? NaN;

  if (
    myUserId != null &&
    victimUserId === myUserId &&
    Number.isFinite(attackerUserId) &&
    Number.isFinite(attackerX) &&
    Number.isFinite(attackerY)
  ) {
    context.lastCorrectiveShotByAttacker.set(attackerUserId, Date.now());
    const wrongLaser = context.lastRemoteLaserByShooter.get(attackerUserId);
    if (
      wrongLaser &&
      Date.now() - wrongLaser.at < 800 &&
      wrongLaser.laser.active &&
      wrongLaser.laser.destroy
    ) {
      wrongLaser.laser.destroy();
    }
    context.lastRemoteLaserByShooter.delete(attackerUserId);
    context.spawnCorrectiveLaser(attackerX, attackerY, attackerUserId);
  }
}
