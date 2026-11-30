import { DEFAULT_PLAYER } from "../game/shared/gameDefaults";
import type { DbService, Player } from "../game/game/db.service";
import type { MonsterProgressEntry } from "../game/models";

const HEALTH_REGEN_INTERVAL_MS = 3000;
const BASE_MAX_HEALTH = 100;
const BASE_DAMAGE = 12;
const BASE_ENERGY_CAP = 10;
const ENERGY_PER_LEVEL = 3;
const MAX_PLAYER_LEVEL = 100;

const clampLevel = (level: number) => {
  const n = Number(level);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(MAX_PLAYER_LEVEL, n));
};

export const expToNextLevel = (level: number) =>
  100 + Math.max(0, clampLevel(level) - 1) * 60;
const maxHealthForLevel = (level: number) =>
  BASE_MAX_HEALTH + Math.max(0, clampLevel(level) - 1) * 8;
const damageForLevel = (level: number) =>
  BASE_DAMAGE + Math.max(0, clampLevel(level) - 1) * 2;
const energyCapForLevel = (level: number) =>
  BASE_ENERGY_CAP + Math.floor(Math.max(0, clampLevel(level) - 1) / ENERGY_PER_LEVEL);

const PLAYER_MONSTER_MODS: Record<string, { maxHealth: number; damage: number }> = {
  keeper19: { maxHealth: 0.85, damage: 0.85 },
  keeper20: { maxHealth: 1.2, damage: 1.2 },
};

export const statsForLevel = (level: number, shipChoice?: string | null) => {
  const base = {
    maxHealth: maxHealthForLevel(level),
    damage: damageForLevel(level),
  };
  if (!shipChoice || !PLAYER_MONSTER_MODS[shipChoice]) {
    return base;
  }
  const mod = PLAYER_MONSTER_MODS[shipChoice];
  return {
    maxHealth: Math.round(base.maxHealth * mod.maxHealth),
    damage: Math.round(base.damage * mod.damage),
  };
};

type MutationState = {
  purchasedSkills: string[];
  skillLevels: Record<string, number>;
  upgradeInProgress: { skillId: string; endsAt: number } | null;
};

const defaultMutationState = (): MutationState => ({
  purchasedSkills: [],
  skillLevels: {},
  upgradeInProgress: null,
});

const REMOVED_SKILL_IDS = ["continuous_laser_super"];

/** Plain player row + Sequelize-compat helpers used by REST routes. */
export type PlayerRecord = Player & {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
  save: () => Promise<void>;
  toJSON: () => Player;
};

const wrapPlayer = (db: DbService, row: Player): PlayerRecord => {
  const player = row as PlayerRecord;
  player.get = (key: string) => (player as any)[key];
  player.set = (key: string, value: unknown) => {
    (player as any)[key] = value;
  };
  player.save = async () => {
    await db.savePlayer(player);
  };
  player.toJSON = () => {
    const {
      get: _g,
      set: _s,
      save: _sv,
      toJSON: _t,
      ...data
    } = player;
    return { ...data };
  };
  return player;
};

const ensureMutationState = async (player: PlayerRecord) => {
  const raw = player.mutations as MutationState | undefined;
  const current =
    raw && Array.isArray(raw.purchasedSkills)
      ? {
          purchasedSkills: raw.purchasedSkills.filter((id) => !REMOVED_SKILL_IDS.includes(id)),
          skillLevels:
            raw.skillLevels && typeof raw.skillLevels === "object" ? raw.skillLevels : {},
          upgradeInProgress: raw.upgradeInProgress ?? null,
        }
      : defaultMutationState();
  const removedFromLevels = { ...current.skillLevels };
  for (const id of REMOVED_SKILL_IDS) delete removedFromLevels[id];
  const next: MutationState = {
    purchasedSkills: current.purchasedSkills,
    skillLevels: removedFromLevels,
    upgradeInProgress:
      current.upgradeInProgress && !REMOVED_SKILL_IDS.includes(current.upgradeInProgress.skillId)
        ? current.upgradeInProgress
        : null,
  };
  const skillsOnlyPurchased = Array.from(
    { length: 9 },
    (_, i) => next.purchasedSkills[i] ?? ""
  );
  const existingSlots = Array.isArray(player.skills) ? player.skills : [];
  let changed =
    JSON.stringify(next) !== JSON.stringify({ ...current, skillLevels: removedFromLevels }) ||
    (!raw && next.purchasedSkills.length === 0 && Object.keys(next.skillLevels).length === 0);
  if (skillsOnlyPurchased.some((s, i) => (existingSlots[i] ?? "") !== s)) {
    player.skills = skillsOnlyPurchased;
    changed = true;
  }
  if (changed) {
    player.mutations = next;
    await player.save();
  }
};

/** Apply completed upgrade: if upgradeInProgress.endsAt <= now, level up and clear. */
export const applyMutationCompletion = async (player: PlayerRecord): Promise<boolean> => {
  const raw = player.mutations as MutationState | undefined;
  if (!raw?.upgradeInProgress) return false;
  const { skillId, endsAt } = raw.upgradeInProgress;
  if (endsAt > Date.now()) return false;
  const levels = {
    ...(raw.skillLevels && typeof raw.skillLevels === "object" ? raw.skillLevels : {}),
  };
  levels[skillId] = Math.min(5, (levels[skillId] ?? 0) + 1);
  const next: MutationState = {
    purchasedSkills: raw.purchasedSkills ?? [],
    skillLevels: levels,
    upgradeInProgress: null,
  };
  player.mutations = next;
  await player.save();
  return true;
};

const ensureHealthDefaults = async (player: PlayerRecord, shipChoice?: string | null) => {
  let changed = false;
  if (player.level == null) {
    player.level = DEFAULT_PLAYER.level;
    changed = true;
  }
  if (player.exp == null) {
    player.exp = DEFAULT_PLAYER.exp;
    changed = true;
  }
  const level = clampLevel(player.level ?? DEFAULT_PLAYER.level);
  if (player.level !== level) {
    player.level = level;
    changed = true;
  }
  const desiredExpToNext = expToNextLevel(level);
  const stats = statsForLevel(level, shipChoice);
  const desiredDamage = stats.damage;
  const desiredMaxHealth = stats.maxHealth;
  if (player.expToNext == null || player.expToNext !== desiredExpToNext) {
    player.expToNext = desiredExpToNext;
    changed = true;
  }
  if (player.damage == null || player.damage !== desiredDamage) {
    player.damage = desiredDamage;
    changed = true;
  }
  if (player.maxHealth == null || player.maxHealth !== desiredMaxHealth) {
    player.maxHealth = desiredMaxHealth;
    changed = true;
  }
  if (player.health == null) {
    player.health = player.maxHealth ?? DEFAULT_PLAYER.maxHealth;
    changed = true;
  }
  if (player.lastHealthAt === undefined) {
    player.lastHealthAt = DEFAULT_PLAYER.lastHealthAt;
    changed = true;
  }
  if (changed) {
    await player.save();
  }
};

const applyHealthRegen = async (player: PlayerRecord, shipChoice?: string | null) => {
  await ensureHealthDefaults(player, shipChoice);
  const maxHealth = player.maxHealth ?? DEFAULT_PLAYER.maxHealth;
  const health = player.health ?? maxHealth;
  if (health <= 0) return;
  if (health >= maxHealth) return;
  const now = Date.now();
  const last = player.lastHealthAt ? new Date(player.lastHealthAt).getTime() : now;
  const elapsed = now - last;
  if (elapsed < HEALTH_REGEN_INTERVAL_MS) return;
  const regen = Math.floor(elapsed / HEALTH_REGEN_INTERVAL_MS);
  const nextHealth = Math.min(maxHealth, health + regen);
  player.health = nextHealth;
  player.lastHealthAt = new Date(now);
  if (shipChoice) {
    const progress = (player.monsterProgress ?? {}) as Record<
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
    if (progress[shipChoice]) {
      progress[shipChoice] = { ...progress[shipChoice], health: nextHealth };
      player.monsterProgress = progress;
    }
  }
  await player.save();
};

const ensureMonsterProgress = async (player: PlayerRecord, shipChoice?: string | null) => {
  if (!shipChoice) return;
  const progress = (player.monsterProgress ?? {}) as Record<string, MonsterProgressEntry>;
  const existingRaw = progress[shipChoice];
  const rawLevel = Number(existingRaw?.level);
  const level =
    Number.isFinite(rawLevel) && rawLevel > 0
      ? clampLevel(rawLevel)
      : player.level ?? DEFAULT_PLAYER.level;
  const rawExp = Number(existingRaw?.exp);
  const exp =
    Number.isFinite(rawExp) && rawExp >= 0 ? rawExp : player.exp ?? DEFAULT_PLAYER.exp;
  const rawExpToNext = Number(existingRaw?.expToNext);
  const expToNext =
    Number.isFinite(rawExpToNext) && rawExpToNext > 0 ? rawExpToNext : expToNextLevel(level);
  const stats = statsForLevel(level, shipChoice);
  const rawMaxHealth = Number(existingRaw?.maxHealth);
  const maxHealth =
    Number.isFinite(rawMaxHealth) && rawMaxHealth > 0 ? rawMaxHealth : stats.maxHealth;
  const rawDamage = Number(existingRaw?.damage);
  const damage = Number.isFinite(rawDamage) && rawDamage > 0 ? rawDamage : stats.damage;
  const dbHealthRaw = Number(player.health);
  const rawHealth = Number(existingRaw?.health);
  const fallbackHealth = player.health ?? maxHealth;
  const chosenHealthRaw = Number.isFinite(dbHealthRaw)
    ? dbHealthRaw
    : Number.isFinite(rawHealth)
      ? rawHealth
      : Number(fallbackHealth);
  const health = Math.max(0, Math.min(maxHealth, chosenHealthRaw));
  const nextProgress = {
    ...progress,
    [shipChoice]: { level, exp, expToNext, health, maxHealth, damage },
  };
  let changed = false;
  if (player.level !== level) {
    player.level = level;
    changed = true;
  }
  if (player.exp !== exp) {
    player.exp = exp;
    changed = true;
  }
  if (player.expToNext !== expToNext) {
    player.expToNext = expToNext;
    changed = true;
  }
  if (player.maxHealth !== maxHealth) {
    player.maxHealth = maxHealth;
    changed = true;
  }
  if (player.damage !== damage) {
    player.damage = damage;
    changed = true;
  }
  if (player.health !== health) {
    player.health = health;
    changed = true;
  }
  if (JSON.stringify(player.monsterProgress) !== JSON.stringify(nextProgress)) {
    player.monsterProgress = nextProgress;
    changed = true;
  }
  if (changed) {
    await player.save();
  }
};

export const getOrCreatePlayer = async (
  db: DbService,
  userId: number,
  shipChoice?: string | null,
  options?: { applyRegen?: boolean }
): Promise<PlayerRecord> => {
  const applyRegen = options?.applyRegen === true;

  const existing = await db.getPlayerByUserId(userId);
  if (existing) {
    const player = wrapPlayer(db, existing);
    await ensureMutationState(player);
    await applyMutationCompletion(player);
    await ensureMonsterProgress(player, shipChoice);
    if (applyRegen) {
      await applyHealthRegen(player, shipChoice);
    }
    return player;
  }

  const level = DEFAULT_PLAYER.level ?? 1;
  const resources = {
    ...DEFAULT_PLAYER.resources,
    scrap: energyCapForLevel(level),
    tokens: 0,
  };
  const created = await db.createPlayer({
    userId,
    name: DEFAULT_PLAYER.name,
    resources,
    shelterLevel: DEFAULT_PLAYER.shelterLevel,
    weapons: DEFAULT_PLAYER.weapons,
    blueprints: DEFAULT_PLAYER.blueprints,
    cosmetics: DEFAULT_PLAYER.cosmetics,
    lastCollectedAt: null,
    health: DEFAULT_PLAYER.health,
    maxHealth: DEFAULT_PLAYER.maxHealth,
    lastHealthAt: DEFAULT_PLAYER.lastHealthAt,
    posX: DEFAULT_PLAYER.posX,
    posY: DEFAULT_PLAYER.posY,
    rotation: DEFAULT_PLAYER.rotation,
    lastPositionAt: DEFAULT_PLAYER.lastPositionAt,
    level,
    exp: DEFAULT_PLAYER.exp,
    expToNext: DEFAULT_PLAYER.expToNext,
    damage: DEFAULT_PLAYER.damage,
    skills: [],
    monsterProgress: {},
    sectorId: null,
    mutations: defaultMutationState(),
  });
  const player = wrapPlayer(db, created);
  await ensureMonsterProgress(player, shipChoice);
  if (applyRegen) {
    await applyHealthRegen(player, shipChoice);
  }
  return player;
};
