import { useRef, useSyncExternalStore } from "react";
import { createStore, type Store } from "./store";
import { getSkillDef } from "../../server/game/shared/skills";
import type { KeeperAppearance } from "../../server/game/shared/keeperAppearance";
import { createAuthSlice, type UserState, type AuthSlice } from "./slices/authSlice";
import {
  getEffectiveEnergyCost,
  getContinuousBeamParams,
  getShieldParams,
  getAccelerationParams,
  getHealingParams,
  getFuryParams,
  getTeleportParams,
  getGravityPitParams,
  CONTINUOUS_BEAM_SKILL_ID,
  SHIELD_SKILL_ID,
  ACCELERATION_SKILL_ID,
  HEALING_SKILL_ID,
  FURY_SKILL_ID,
  TELEPORT_SKILL_ID,
  GRAVITY_PIT_SKILL_ID,
} from "../../server/game/shared/mutation";

export type PlayerState = {
  id: number;
  userId: number | null;
  name: string;
  resources: {
    scrap: number;
    tokens: number;
  };
  health: number;
  maxHealth: number;
  level: number;
  exp: number;
  expToNext: number;
  damage: number;
  skills: string[];
  lastHealthAt: string | null;
  posX: number;
  posY: number;
  rotation: number;
  lastPositionAt: string | null;
  shelterLevel: number;
  weapons: Array<{
    id: string;
    name: string;
    power: number;
  }>;
  blueprints: string[];
  cosmetics: string[];
  lastCollectedAt: string | null;
  /** Mutation state (purchased skills, levels, upgrade in progress). */
  mutations?: {
    purchasedSkills: string[];
    skillLevels: Record<string, number>;
    upgradeInProgress: { skillId: string; endsAt: number } | null;
  };
  monsterProgress?: Record<
    string,
    {
      level: number;
      exp: number;
      expToNext: number;
      health: number;
      maxHealth: number;
      damage: number;
    }
  >;
};

export type { UserState } from "./slices/authSlice";

type GameStore = AuthSlice & {
  player: PlayerState | null;
  user: UserState | null;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  isLoading: boolean;
  // authLoading, sessionReady, authError come from AuthSlice
  // user also comes from AuthSlice, but we keep it here for backward compatibility
  error: string | null;
  deathInfo: {
    lostTokens: number;
    lostExp: number;
    expPercent?: number;
    tokenPercent?: number;
    killedBy?: string;
    killedByUserId?: number;
  } | null;
  /** Cycle of Vengeance buff from server (target sector, expiresAt) */
  vengeance: {
    targetUserId: number;
    targetNickname: string;
    expiresAt: number;
    targetSectorId: string | null;
    targetSectorName: string | null;
  } | null;
  setVengeance: (v: GameStore["vengeance"]) => void;
  /** Hunted debuff from server (when someone is hunting you) */
  hunted: {
    hunterUserId: number;
    hunterNickname: string;
    expiresAt: number;
  } | null;
  setHunted: (v: GameStore["hunted"]) => void;
  levelUpCelebration: { level: number; previousLevel: number } | null;
  pendingRespawn: boolean;
  /** When set, Phaser sends respawn_vengeance with this userId */
  vengeanceRespawnTargetUserId: number | null;
  /** Daily quest progress for current sector */
  dailyQuest: {
    id: number;
    sectorId: string;
    sectorName?: string;
    questType: "mob_kills" | "pvp_kills";
    killsRequired: number;
    killsCompleted: number;
    timeLimitMinutes: number;
    startedAt: number;
    expiresAt: number;
    completedAt: number | null;
    failedAt: number | null;
    rewardExp: number;
    rewardTokens: number;
    timeRemaining: number;
  } | null;
  setDailyQuest: (quest: GameStore["dailyQuest"]) => void;
  /** All active quests for current sector */
  activeQuests: Array<GameStore["dailyQuest"]>;
  setActiveQuests: (quests: GameStore["activeQuests"]) => void;
  /** Quest availability for current sector */
  questAvailable: boolean;
  setQuestAvailable: (available: boolean) => void;
  /** Current sector quest info (when quest is null but we have sector info) */
  currentSectorQuestInfo: {
    sectorId: string;
    sectorName: string;
    available: boolean; // Общая доступность (для обратной совместимости)
    completedAt: number | null; // Время завершения последнего квеста (для обратной совместимости)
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
  } | null;
  setCurrentSectorQuestInfo: (info: GameStore["currentSectorQuestInfo"]) => void;
  /** Current sector id (set by Phaser on sector apply); used to ignore quest_progress for other sectors */
  currentSectorId: string | null;
  setCurrentSectorId: (id: string | null) => void;
  /** Current sector meta for HUD (sectors panel / lower-grade travel) */
  currentSectorMeta: {
    id: string;
    level: number;
    grade: number;
    name: string;
    title?: string;
    color: string;
  } | null;
  setCurrentSectorMeta: (meta: GameStore["currentSectorMeta"]) => void;
  /** Local keeper visual evolution snapshot (from presence / skills) */
  keeperAppearance: KeeperAppearance | null;
  setKeeperAppearance: (appearance: KeeperAppearance | null) => void;
  /** Whether PvP is allowed in the current sector (false = white sector; hide PvP quest) */
  currentSectorPvpAllowed: boolean;
  setCurrentSectorPvpAllowed: (value: boolean) => void;
  /** Quest completion celebration (shows fanfare) */
  questCompleteReward: { exp: number; tokens: number } | null;
  setQuestCompleteReward: (reward: GameStore["questCompleteReward"]) => void;
  loadSession: () => Promise<void>;
  loadPlayer: () => Promise<void>;
  loadMutation: () => Promise<void>;
  purchaseMutationSkill: (skillId: string) => Promise<void>;
  startMutationUpgrade: (skillId: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setNickname: (nickname: string) => Promise<void>;
  collectResource: (resource: "scrap" | "tokens") => Promise<void>;
  consumeEnergy: (amount?: number) => Promise<void>;
  damagePlayer: (amount: number) => Promise<void>;
  craftRecipe: (recipeId: string) => Promise<void>;
  upgradeShelter: () => Promise<void>;
  applyPlayerUpdate: (patch: Partial<PlayerState> & { previousLevel?: number }) => void;
  addSkill: (skill: string) => Promise<void>;
  setSkillSlots: (slots: string[]) => Promise<void>;
  triggerSkillSlot: (slotIndex: number) => Promise<boolean>;
  /** Set by Phaser: true when local player is inside the safe zone (skills disabled) */
  playerInSafeZone: boolean;
  setPlayerInSafeZone: (value: boolean) => void;
  /** skillId -> timestamp (ms) when cooldown ends */
  skillCooldowns: Record<string, number>;
  activeSkillEffect: { skillId: string; expiresAt: number } | null;
  setActiveSkillEffect: (effect: { skillId: string; expiresAt: number } | null) => void;
  /** Set when a skill with serverEffect (e.g. immunity) is used; Phaser sends the message and clears it */
  pendingServerSkillEffect: { skillId: string; durationMs: number } | null;
  setPendingServerSkillEffect: (effect: { skillId: string; durationMs: number } | null) => void;
  clearDeath: () => void;
  setDeathInfo: (info: { lostTokens: number; lostExp: number; expPercent?: number; tokenPercent?: number; killedBy?: string; killedByUserId?: number } | null) => void;
  clearLevelUpCelebration: () => void;
  requestRespawn: () => void;
  requestRespawnVengeance: (killedByUserId: number) => void;
  clearRespawnRequest: () => void;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  /** Safe exit: set true when user clicks Exit; arena sends request_exit and starts countdown */
  exitRequested: boolean;
  /** Seconds left until disconnect (5..0); null when not exiting */
  exitCountdown: number | null;
  requestExitGame: () => void;
  setExitCountdown: (seconds: number | null) => void;
  clearExitCountdown: () => void;
  /** Called by arena after sending request_exit: stop requesting, show 5s countdown */
  onExitRequestSent: () => void;
  /** If true, after exit_ready we also call logout (used by "Log out" button) */
  exitThenLogout: boolean;
  setExitThenLogout: (value: boolean) => void;
  /** Set by Phaser: true when local player health < ~25% (red vignette, tension music, etc.) */
  lowHealthActive: boolean;
  setLowHealthActive: (value: boolean) => void;
  /** Brief "X killed Y" message for sector (set by Phaser on sector_kill_flash), cleared after ~2s */
  sectorKillFlash: { killerName: string; victimName: string } | null;
  setSectorKillFlash: (v: { killerName: string; victimName: string } | null) => void;
};

// Auth helpers moved to authSlice.ts

// Request helper for player-related operations
const request = async <T>(url: string, options?: RequestInit) => {
  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers as Record<string, string> | undefined),
    },
  });

  const data = (await response.json()) as T;
  if (!response.ok) {
    const error = (data as { error?: string }).error ?? "Request failed.";
    throw new Error(error);
  }

  return data;
};

let saveSettingsTimer: number | null = null;
const scheduleSaveAudioSettings = (next: {
  musicVolume?: number;
  sfxVolume?: number;
}) => {
  if (typeof window === "undefined") {
    return;
  }
  if (saveSettingsTimer) {
    window.clearTimeout(saveSettingsTimer);
  }
  saveSettingsTimer = window.setTimeout(() => {
    saveSettingsTimer = null;
    void fetch("/api/user/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {
      // ignore network errors; we'll try again on next change
    });
  }, 350);
};

export const gameStore: Store<GameStore> = (() => {
  const store = createStore<GameStore>({} as GameStore);
  const set: typeof store.setState = store.setState;
  const initial: GameStore = {
  ...createAuthSlice(set),
  player: null,
  user: null,
  musicVolume: 0.45,
  sfxVolume: 0.55,
  isLoading: false,
  deathInfo: null,
  vengeance: null,
  setVengeance: (v) => set({ vengeance: v }),
  hunted: null,
  setHunted: (v) => set({ hunted: v }),
  levelUpCelebration: null,
  pendingRespawn: false,
  vengeanceRespawnTargetUserId: null,
  dailyQuest: null,
  setDailyQuest: (quest) => set({ dailyQuest: quest }),
  activeQuests: [],
  setActiveQuests: (quests) => set({ activeQuests: quests }),
  questAvailable: false,
  setQuestAvailable: (available: boolean) => set({ questAvailable: available }),
  currentSectorQuestInfo: null,
  setCurrentSectorQuestInfo: (info) => set({ currentSectorQuestInfo: info }),
  currentSectorId: null,
  setCurrentSectorId: (id) => set({ currentSectorId: id }),
  currentSectorMeta: null,
  setCurrentSectorMeta: (meta) => set({ currentSectorMeta: meta }),
  keeperAppearance: null,
  setKeeperAppearance: (appearance) => set({ keeperAppearance: appearance }),
  currentSectorPvpAllowed: false,
  setCurrentSectorPvpAllowed: (value) => set({ currentSectorPvpAllowed: value }),
  questCompleteReward: null,
  setQuestCompleteReward: (reward) => set({ questCompleteReward: reward }),
  error: null,
  playerInSafeZone: false,
  setPlayerInSafeZone: (value) => set({ playerInSafeZone: value }),
  exitRequested: false,
  exitCountdown: null,
  requestExitGame: () => set({ exitRequested: true }),
  setExitCountdown: (seconds) => set({ exitCountdown: seconds }),
  clearExitCountdown: () =>
    set({ exitRequested: false, exitCountdown: null }),
  onExitRequestSent: () =>
    set({ exitRequested: false, exitCountdown: 5 }),
  exitThenLogout: false,
  setExitThenLogout: (value) => set({ exitThenLogout: value }),
  lowHealthActive: false,
  setLowHealthActive: (value) => set({ lowHealthActive: value }),
  sectorKillFlash: null,
  setSectorKillFlash: (v) => set({ sectorKillFlash: v }),
  skillCooldowns: {},
  activeSkillEffect: null,
  pendingServerSkillEffect: null,

  loadPlayer: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await request<{ player: PlayerState & { mutations?: PlayerState["mutations"] }; user: UserState }>(
        "/api/player"
      );
      const baseSkills = data.player.skills ?? [];
      const purchased = new Set(data.player.mutations?.purchasedSkills ?? []);
      const merged: string[] = baseSkills.filter((id) => id && purchased.has(id));
      while (merged.length < 9) merged.push("");
      const playerWithMutation = {
        ...data.player,
        skills: merged.slice(0, 9),
        mutations: data.player.mutations ?? {
          purchasedSkills: [],
          skillLevels: {},
          upgradeInProgress: null,
        },
      };
      set((state) => {
        const wasDead = (state.player?.health ?? 1) <= 0;
        const isDead = (playerWithMutation.health ?? 1) <= 0;
        state.player = playerWithMutation;
        state.user = data.user;
        state.isLoading = false;
        state.deathInfo = (playerWithMutation.health ?? 1) <= 0 ? state.deathInfo : null;
        state.pendingRespawn = isDead ? (wasDead ? state.pendingRespawn : false) : false;
        if (data.user?.musicVolume != null) state.musicVolume = data.user.musicVolume;
        if (data.user?.sfxVolume != null) state.sfxVolume = data.user.sfxVolume;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Load failed.";
      if (message.includes("Unauthorized")) {
        set({ error: message, isLoading: false, player: null });
      } else {
        set({ error: message, isLoading: false });
      }
    }
  },

  collectResource: async (resource) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/collect", {
        method: "POST",
        body: JSON.stringify({ resource }),
      });
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Collect failed.",
      });
    }
  },
  consumeEnergy: async (amount = 1) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/consume-energy", {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Energy use failed.",
      });
    }
  },
  damagePlayer: async (amount) => {
    set({ error: null });
    try {
      const data = await request<{
        player: PlayerState;
        death?: { lostTokens: number; lostExp: number; killedBy?: string };
      }>("/api/damage-player", {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      set((state) => {
        const wasDead = (state.player?.health ?? 1) <= 0;
        const isDead = (data.player.health ?? 1) <= 0;
        state.player = data.player;
        state.deathInfo = data.death ?? state.deathInfo;
        state.pendingRespawn = isDead ? (wasDead ? state.pendingRespawn : false) : false;
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Damage failed.",
      });
    }
  },
  craftRecipe: async (recipeId) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/craft", {
        method: "POST",
        body: JSON.stringify({ recipeId }),
      });
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Craft failed.",
      });
    }
  },
  upgradeShelter: async () => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>(
        "/api/upgrade-shelter",
        {
          method: "POST",
        }
      );
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Upgrade failed.",
      });
    }
  },
  applyPlayerUpdate: (patch) => {
    set((state) => {
      if (!state.player) return;
      const wasDead = (state.player.health ?? 1) <= 0;
      const prevLevel =
        typeof patch.previousLevel === "number"
          ? patch.previousLevel
          : (state.player.level ?? 1);
      const newLevel = typeof patch.level === "number" ? patch.level : null;
      Object.assign(state.player, patch);
      const shouldClearDeath = (patch.health ?? state.player.health) > 0;
      const isDead = (state.player.health ?? 1) <= 0;
      if (shouldClearDeath) state.deathInfo = null;
      if (newLevel != null && newLevel > prevLevel) {
        state.levelUpCelebration = { level: newLevel, previousLevel: prevLevel };
      }
      if (shouldClearDeath) {
        state.pendingRespawn = false;
      } else if (isDead && !wasDead) {
        state.pendingRespawn = false;
      }
    });
  },
  loadMutation: async () => {
    set({ error: null });
    try {
      const data = await request<{
        mutations: { purchasedSkills: string[]; skillLevels: Record<string, number>; upgradeInProgress: { skillId: string; endsAt: number } | null };
        tokens: number;
        player: PlayerState;
      }>("/api/mutation");
      set((state) => {
        if (state.player) {
          state.player.mutations = data.mutations;
          state.player.resources = { ...state.player.resources, tokens: data.tokens };
        }
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Не удалось загрузить мутации.",
      });
    }
  },
  purchaseMutationSkill: async (skillId) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState; mutations: PlayerState["mutations"] }>("/api/mutation", {
        method: "POST",
        body: JSON.stringify({ action: "purchase", skillId }),
      });
      set((state) => {
        if (state.player && data.player) {
          state.player = { ...state.player, ...data.player };
          state.player.mutations = data.mutations ?? state.player.mutations;
        }
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Покупка не удалась.",
      });
      throw error;
    }
  },
  startMutationUpgrade: async (skillId) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState; mutations: PlayerState["mutations"] }>("/api/mutation", {
        method: "POST",
        body: JSON.stringify({ action: "upgrade", skillId }),
      });
      set((state) => {
        if (state.player && data.player) {
          state.player = { ...state.player, ...data.player };
          state.player.mutations = data.mutations ?? state.player.mutations;
        }
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Улучшение не запущено.",
      });
      throw error;
    }
  },
  addSkill: async (skill) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/skills", {
        method: "POST",
        body: JSON.stringify({ skill }),
      });
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Skill failed.",
      });
    }
  },
  setSkillSlots: async (slots) => {
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/skills", {
        method: "PUT",
        body: JSON.stringify({ skills: slots }),
      });
      set({ player: data.player });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Failed to reorder skills.",
      });
    }
  },
  triggerSkillSlot: async (slotIndex) => {
    const state = gameStore.getState();
    const baseSkills = (state.player?.skills ?? []).slice(0, 9);
    const skillId = baseSkills[slotIndex];
    if (!skillId) {
      return false;
    }
    const def = getSkillDef(skillId);
    if (!def) {
      return false;
    }
    const level = state.player?.mutations?.skillLevels?.[skillId] ?? 0;
    const energyCost = getEffectiveEnergyCost(def.energyCost, level);
    if (state.playerInSafeZone) {
      set({ error: "В безопасной зоне навыки использовать нельзя." });
      return false;
    }
    const cooldownEndsAt = state.skillCooldowns?.[skillId] ?? 0;
    if (cooldownEndsAt > Date.now()) {
      const sec = Math.ceil((cooldownEndsAt - Date.now()) / 1000);
      set({ error: `Перезарядка: ${sec} сек.` });
      return false;
    }
    const energy = state.player?.resources?.scrap ?? 0;
    if (energy < energyCost) {
      set({ error: "Недостаточно энергии." });
      return false;
    }
    set({ error: null });
    try {
      const data = await request<{ player: PlayerState }>("/api/consume-energy", {
        method: "POST",
        body: JSON.stringify({ amount: energyCost }),
      });
      set({ player: data.player });
      const durationMs =
        skillId === CONTINUOUS_BEAM_SKILL_ID && level >= 1
          ? getContinuousBeamParams(level).durationMs
          : skillId === SHIELD_SKILL_ID && level >= 1
            ? getShieldParams(level).durationMs
            : skillId === ACCELERATION_SKILL_ID && level >= 1
              ? getAccelerationParams(level).durationMs
              : skillId === HEALING_SKILL_ID && level >= 1
                ? getHealingParams(level).durationMs
                : skillId === FURY_SKILL_ID && level >= 1
                  ? getFuryParams(level).durationMs
                  : skillId === TELEPORT_SKILL_ID && level >= 1
                    ? getTeleportParams(level).castTimeMs
                    : skillId === GRAVITY_PIT_SKILL_ID && level >= 1
                      ? getGravityPitParams(level).durationMs
                      : def.durationMs ?? 0;
      if (durationMs > 0) {
        set({
          activeSkillEffect: {
            skillId: def.id,
            expiresAt: Date.now() + durationMs,
          },
        });
      }
      if ((def.serverEffect === "immunity" || def.serverEffect === "healing" || def.serverEffect === "fury" || def.serverEffect === "teleport" || def.serverEffect === "gravity_pit") && durationMs > 0) {
        set({ pendingServerSkillEffect: { skillId: def.id, durationMs } });
      }
      const cooldownMs = def.cooldownMs ?? 0;
      if (cooldownMs > 0) {
        set((s) => {
          s.skillCooldowns[def.id] = Date.now() + cooldownMs;
        });
      }
      return true;
    } catch {
      set({
        error: "Недостаточно энергии.",
      });
      return false;
    }
  },
  setActiveSkillEffect: (effect) => set({ activeSkillEffect: effect }),
  setPendingServerSkillEffect: (effect) => set({ pendingServerSkillEffect: effect }),
  clearDeath: () => set({ deathInfo: null }),
  setDeathInfo: (info) => set({ deathInfo: info }),
  clearLevelUpCelebration: () => set({ levelUpCelebration: null }),
  requestRespawn: () =>
    set({ pendingRespawn: true, vengeanceRespawnTargetUserId: null }),
  requestRespawnVengeance: (killedByUserId) =>
    set({ pendingRespawn: true, vengeanceRespawnTargetUserId: killedByUserId }),
  clearRespawnRequest: () =>
    set({ pendingRespawn: false, vengeanceRespawnTargetUserId: null }),
  setMusicVolume: (value) =>
    set((state) => {
      state.musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
      scheduleSaveAudioSettings({ musicVolume: state.musicVolume });
    }),
  setSfxVolume: (value) =>
    set((state) => {
      state.sfxVolume = Math.max(0, Math.min(1, Number(value) || 0));
      scheduleSaveAudioSettings({ sfxVolume: state.sfxVolume });
    }),
  };
  store.setState(initial);
  return store;
})();

/**
 * React selector hook. Store often mutates nested fields in place (legacy set(s => …)),
 * so snapshots are keyed by store version (__v) for stable useSyncExternalStore.
 */
export function useGameStore<T>(selector: (state: GameStore) => T): T {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const cacheRef = useRef<{ v: number; value: T } | null>(null);

  const subscribe = (onStoreChange: () => void) =>
    gameStore.subscribe(() => onStoreChange());

  const getSnapshot = (): { v: number; value: T } => {
    const state = gameStore.getState() as GameStore & { __v?: number };
    const v = state.__v ?? 0;
    if (cacheRef.current && cacheRef.current.v === v) {
      return cacheRef.current;
    }
    const next = { v, value: selectorRef.current(gameStore.getState()) };
    cacheRef.current = next;
    return next;
  };

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).value;
}

export type { GameStore };
