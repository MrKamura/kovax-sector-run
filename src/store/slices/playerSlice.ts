import { getSkillDef } from "../../../server/game/shared/skills";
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
} from "../../../server/game/shared/mutation";
import type { KeeperAppearance } from "../../../server/game/shared/keeperAppearance";
import {
  computeKeeperAppearance,
  parseKeeperAppearance,
} from "../../../server/game/shared/keeperAppearance";
import type { UserState } from "./authSlice";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// SetState type (same shape as authSlice)
// ---------------------------------------------------------------------------

type SetState = (
  partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void),
  replace?: boolean
) => void;

// ---------------------------------------------------------------------------
// Request helper (same pattern as authSlice)
// ---------------------------------------------------------------------------

const request = async <T>(url: string, options?: RequestInit): Promise<T> => {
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

// ---------------------------------------------------------------------------
// Slice interface (subset of GameStore that belongs to player domain)
// ---------------------------------------------------------------------------

export type PlayerSlice = {
  player: PlayerState | null;
  isLoading: boolean;
  error: string | null;
  deathInfo: {
    lostTokens: number;
    lostExp: number;
    expPercent?: number;
    tokenPercent?: number;
    killedBy?: string;
    killedByUserId?: number;
  } | null;
  levelUpCelebration: { level: number; previousLevel: number } | null;
  pendingRespawn: boolean;
  vengeanceRespawnTargetUserId: number | null;
  playerInSafeZone: boolean;
  setPlayerInSafeZone: (value: boolean) => void;
  skillCooldowns: Record<string, number>;
  activeSkillEffect: { skillId: string; expiresAt: number } | null;
  setActiveSkillEffect: (effect: { skillId: string; expiresAt: number } | null) => void;
  pendingServerSkillEffect: { skillId: string; durationMs: number } | null;
  setPendingServerSkillEffect: (effect: { skillId: string; durationMs: number } | null) => void;
  /** Keeper visual evolution (cosmetics only). */
  keeperAppearance: KeeperAppearance | null;
  setKeeperAppearance: (appearance: KeeperAppearance | null) => void;

  loadPlayer: () => Promise<void>;
  collectResource: (resource: "scrap" | "tokens") => Promise<void>;
  consumeEnergy: (amount?: number) => Promise<void>;
  damagePlayer: (amount: number) => Promise<void>;
  craftRecipe: (recipeId: string) => Promise<void>;
  upgradeShelter: () => Promise<void>;
  applyPlayerUpdate: (patch: Partial<PlayerState> & { previousLevel?: number }) => void;
  loadMutation: () => Promise<void>;
  purchaseMutationSkill: (skillId: string) => Promise<void>;
  startMutationUpgrade: (skillId: string) => Promise<void>;
  addSkill: (skill: string) => Promise<void>;
  setSkillSlots: (slots: string[]) => Promise<void>;
  triggerSkillSlot: (slotIndex: number) => Promise<boolean>;

  clearDeath: () => void;
  setDeathInfo: (info: { lostTokens: number; lostExp: number; expPercent?: number; tokenPercent?: number; killedBy?: string; killedByUserId?: number } | null) => void;
  clearLevelUpCelebration: () => void;
  requestRespawn: () => void;
  requestRespawnVengeance: (killedByUserId: number) => void;
  clearRespawnRequest: () => void;
};

// ---------------------------------------------------------------------------
// Slice factory
// ---------------------------------------------------------------------------

/**
 * `getState` is a lazy accessor so the slice can read the *full* store state
 * (including fields from other slices) without circular imports.
 * The caller (gameStore) provides it after the store is created.
 */
export function createPlayerSlice(
  set: SetState,
  getState: () => Record<string, unknown>
): PlayerSlice {
  return {
    player: null,
    isLoading: false,
    error: null,
    deathInfo: null,
    levelUpCelebration: null,
    pendingRespawn: false,
    vengeanceRespawnTargetUserId: null,
    playerInSafeZone: false,
    setPlayerInSafeZone: (value) => set({ playerInSafeZone: value }),
    skillCooldowns: {},
    activeSkillEffect: null,
    setActiveSkillEffect: (effect) => set({ activeSkillEffect: effect }),
    pendingServerSkillEffect: null,
    setPendingServerSkillEffect: (effect) => set({ pendingServerSkillEffect: effect }),
    keeperAppearance: null,
    setKeeperAppearance: (appearance) => set({ keeperAppearance: appearance }),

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
          const wasDead = ((state.player as PlayerState | null)?.health ?? 1) <= 0;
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
          const fromApi = parseKeeperAppearance(playerWithMutation.appearance);
          if (fromApi) {
            state.keeperAppearance = fromApi;
          } else if (data.user?.id != null) {
            state.keeperAppearance = computeKeeperAppearance(
              playerWithMutation.level ?? 1,
              playerWithMutation.mutations?.skillLevels ?? {},
              {},
              data.user.id
            );
          }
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
          const wasDead = ((state.player as PlayerState | null)?.health ?? 1) <= 0;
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
        const currentPlayer = state.player as PlayerState | null;
        if (!currentPlayer) return;
        const wasDead = (currentPlayer.health ?? 1) <= 0;
        const prevLevel =
          typeof patch.previousLevel === "number"
            ? patch.previousLevel
            : (currentPlayer.level ?? 1);
        const newLevel = typeof patch.level === "number" ? patch.level : null;
        Object.assign(currentPlayer, patch);
        const shouldClearDeath = (patch.health ?? currentPlayer.health) > 0;
        const isDead = (currentPlayer.health ?? 1) <= 0;
        if (shouldClearDeath) state.deathInfo = null;
        if (newLevel != null && newLevel > prevLevel) {
          state.levelUpCelebration = { level: newLevel, previousLevel: prevLevel };
          // Recompute keeper appearance on level up (visual evolution)
          const userId = (state as { user?: { id?: number } }).user?.id;
          if (userId) {
            const skillLevels = currentPlayer.mutations?.skillLevels ?? {};
            const newAppearance = computeKeeperAppearance(
              newLevel,
              skillLevels,
              {},
              userId
            );
            state.keeperAppearance = newAppearance;
          }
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
          const currentPlayer = state.player as PlayerState | null;
          if (currentPlayer) {
            currentPlayer.mutations = data.mutations;
            currentPlayer.resources = { ...currentPlayer.resources, tokens: data.tokens };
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
          const currentPlayer = state.player as PlayerState | null;
          if (currentPlayer && data.player) {
            state.player = { ...currentPlayer, ...data.player };
            (state.player as PlayerState).mutations = data.mutations ?? currentPlayer.mutations;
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
          const currentPlayer = state.player as PlayerState | null;
          if (currentPlayer && data.player) {
            state.player = { ...currentPlayer, ...data.player };
            (state.player as PlayerState).mutations = data.mutations ?? currentPlayer.mutations;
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
      const state = getState();
      const baseSkills = ((state.player as PlayerState | null)?.skills ?? []).slice(0, 9);
      const skillId = baseSkills[slotIndex];
      if (!skillId) {
        return false;
      }
      const def = getSkillDef(skillId);
      if (!def) {
        return false;
      }
      const level = (state.player as PlayerState | null)?.mutations?.skillLevels?.[skillId] ?? 0;
      const energyCost = getEffectiveEnergyCost(def.energyCost, level);
      if (state.playerInSafeZone) {
        set({ error: "В безопасной зоне навыки использовать нельзя." });
        return false;
      }
      const cooldownEndsAt = (state.skillCooldowns as Record<string, number>)?.[skillId] ?? 0;
      if (cooldownEndsAt > Date.now()) {
        const sec = Math.ceil((cooldownEndsAt - Date.now()) / 1000);
        set({ error: `Перезарядка: ${sec} сек.` });
        return false;
      }
      const energy = (state.player as PlayerState | null)?.resources?.scrap ?? 0;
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
            (s.skillCooldowns as Record<string, number>)[def.id] = Date.now() + cooldownMs;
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

    clearDeath: () => set({ deathInfo: null }),
    setDeathInfo: (info) => set({ deathInfo: info }),
    clearLevelUpCelebration: () => set({ levelUpCelebration: null }),
    requestRespawn: () =>
      set({ pendingRespawn: true, vengeanceRespawnTargetUserId: null }),
    requestRespawnVengeance: (killedByUserId) =>
      set({ pendingRespawn: true, vengeanceRespawnTargetUserId: killedByUserId }),
    clearRespawnRequest: () =>
      set({ pendingRespawn: false, vengeanceRespawnTargetUserId: null }),
  };
}