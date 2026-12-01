"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrCreatePlayer = exports.applyMutationCompletion = void 0;
const gameDefaults_1 = require("../game/shared/gameDefaults");
const utils_1 = require("../game/shared/utils");
const HEALTH_REGEN_INTERVAL_MS = 3000;
const MAX_PLAYER_LEVEL = 100;
/** Phase 2: cosmetic shells — no combat difference. */
const PLAYER_MONSTER_MODS = {
    keeper19: { maxHealth: 1, damage: 1 },
    keeper20: { maxHealth: 1, damage: 1 },
};
const defaultMutationState = () => ({
    purchasedSkills: [],
    skillLevels: {},
    upgradeInProgress: null,
});
const REMOVED_SKILL_IDS = ["continuous_laser_super"];
const wrapPlayer = (db, row) => {
    const player = row;
    player.get = (key) => player[key];
    player.set = (key, value) => {
        player[key] = value;
    };
    player.save = async () => {
        await db.savePlayer(player);
    };
    player.toJSON = () => {
        const { get: _g, set: _s, save: _sv, toJSON: _t, ...data } = player;
        return { ...data };
    };
    return player;
};
const ensureMutationState = async (player) => {
    const raw = player.mutations;
    const current = raw && Array.isArray(raw.purchasedSkills)
        ? {
            purchasedSkills: raw.purchasedSkills.filter((id) => !REMOVED_SKILL_IDS.includes(id)),
            skillLevels: raw.skillLevels && typeof raw.skillLevels === "object" ? raw.skillLevels : {},
            upgradeInProgress: raw.upgradeInProgress ?? null,
        }
        : defaultMutationState();
    const removedFromLevels = { ...current.skillLevels };
    for (const id of REMOVED_SKILL_IDS)
        delete removedFromLevels[id];
    const next = {
        purchasedSkills: current.purchasedSkills,
        skillLevels: removedFromLevels,
        upgradeInProgress: current.upgradeInProgress && !REMOVED_SKILL_IDS.includes(current.upgradeInProgress.skillId)
            ? current.upgradeInProgress
            : null,
    };
    const skillsOnlyPurchased = Array.from({ length: 9 }, (_, i) => next.purchasedSkills[i] ?? "");
    const existingSlots = Array.isArray(player.skills) ? player.skills : [];
    let changed = JSON.stringify(next) !== JSON.stringify({ ...current, skillLevels: removedFromLevels }) ||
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
const applyMutationCompletion = async (player) => {
    const raw = player.mutations;
    if (!raw?.upgradeInProgress)
        return false;
    const { skillId, endsAt } = raw.upgradeInProgress;
    if (endsAt > Date.now())
        return false;
    const levels = {
        ...(raw.skillLevels && typeof raw.skillLevels === "object" ? raw.skillLevels : {}),
    };
    levels[skillId] = Math.min(5, (levels[skillId] ?? 0) + 1);
    const next = {
        purchasedSkills: raw.purchasedSkills ?? [],
        skillLevels: levels,
        upgradeInProgress: null,
    };
    player.mutations = next;
    await player.save();
    return true;
};
exports.applyMutationCompletion = applyMutationCompletion;
const ensureHealthDefaults = async (player, shipChoice) => {
    let changed = false;
    if (player.level == null) {
        player.level = gameDefaults_1.DEFAULT_PLAYER.level;
        changed = true;
    }
    if (player.exp == null) {
        player.exp = gameDefaults_1.DEFAULT_PLAYER.exp;
        changed = true;
    }
    const level = (0, utils_1.clampLevel)(player.level ?? gameDefaults_1.DEFAULT_PLAYER.level);
    if (player.level !== level) {
        player.level = level;
        changed = true;
    }
    const desiredExpToNext = (0, utils_1.expToNextLevel)(level);
    const stats = (0, utils_1.playerStatsForLevel)(level, shipChoice);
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
        player.health = player.maxHealth ?? gameDefaults_1.DEFAULT_PLAYER.maxHealth;
        changed = true;
    }
    if (player.lastHealthAt === undefined) {
        player.lastHealthAt = gameDefaults_1.DEFAULT_PLAYER.lastHealthAt;
        changed = true;
    }
    if (changed) {
        await player.save();
    }
};
const applyHealthRegen = async (player, shipChoice) => {
    await ensureHealthDefaults(player, shipChoice);
    const maxHealth = player.maxHealth ?? gameDefaults_1.DEFAULT_PLAYER.maxHealth;
    const health = player.health ?? maxHealth;
    if (health <= 0)
        return;
    if (health >= maxHealth)
        return;
    const now = Date.now();
    const last = player.lastHealthAt ? new Date(player.lastHealthAt).getTime() : now;
    const elapsed = now - last;
    if (elapsed < HEALTH_REGEN_INTERVAL_MS)
        return;
    const regen = Math.floor(elapsed / HEALTH_REGEN_INTERVAL_MS);
    const nextHealth = Math.min(maxHealth, health + regen);
    player.health = nextHealth;
    player.lastHealthAt = new Date(now);
    if (shipChoice) {
        const progress = (player.monsterProgress ?? {});
        if (progress[shipChoice]) {
            progress[shipChoice] = { ...progress[shipChoice], health: nextHealth };
            player.monsterProgress = progress;
        }
    }
    await player.save();
};
const ensureMonsterProgress = async (player, shipChoice) => {
    if (!shipChoice)
        return;
    const progress = (player.monsterProgress ?? {});
    const existingRaw = progress[shipChoice];
    const rawLevel = Number(existingRaw?.level);
    const level = Number.isFinite(rawLevel) && rawLevel > 0
        ? (0, utils_1.clampLevel)(rawLevel)
        : player.level ?? gameDefaults_1.DEFAULT_PLAYER.level;
    const rawExp = Number(existingRaw?.exp);
    const exp = Number.isFinite(rawExp) && rawExp >= 0 ? rawExp : player.exp ?? gameDefaults_1.DEFAULT_PLAYER.exp;
    const rawExpToNext = Number(existingRaw?.expToNext);
    const expToNext = Number.isFinite(rawExpToNext) && rawExpToNext > 0 ? rawExpToNext : (0, utils_1.expToNextLevel)(level);
    const stats = (0, utils_1.playerStatsForLevel)(level, shipChoice);
    const rawMaxHealth = Number(existingRaw?.maxHealth);
    const maxHealth = Number.isFinite(rawMaxHealth) && rawMaxHealth > 0 ? rawMaxHealth : stats.maxHealth;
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
const getOrCreatePlayer = async (db, userId, shipChoice, options) => {
    const applyRegen = options?.applyRegen === true;
    const existing = await db.getPlayerByUserId(userId);
    if (existing) {
        const player = wrapPlayer(db, existing);
        await ensureMutationState(player);
        await (0, exports.applyMutationCompletion)(player);
        await ensureMonsterProgress(player, shipChoice);
        if (applyRegen) {
            await applyHealthRegen(player, shipChoice);
        }
        return player;
    }
    const level = gameDefaults_1.DEFAULT_PLAYER.level ?? 1;
    const resources = {
        ...gameDefaults_1.DEFAULT_PLAYER.resources,
        scrap: (0, utils_1.energyCapForLevel)(level),
        tokens: 0,
    };
    const created = await db.createPlayer({
        userId,
        name: gameDefaults_1.DEFAULT_PLAYER.name,
        resources,
        shelterLevel: gameDefaults_1.DEFAULT_PLAYER.shelterLevel,
        weapons: gameDefaults_1.DEFAULT_PLAYER.weapons,
        blueprints: gameDefaults_1.DEFAULT_PLAYER.blueprints,
        cosmetics: gameDefaults_1.DEFAULT_PLAYER.cosmetics,
        lastCollectedAt: null,
        health: gameDefaults_1.DEFAULT_PLAYER.health,
        maxHealth: gameDefaults_1.DEFAULT_PLAYER.maxHealth,
        lastHealthAt: gameDefaults_1.DEFAULT_PLAYER.lastHealthAt,
        posX: gameDefaults_1.DEFAULT_PLAYER.posX,
        posY: gameDefaults_1.DEFAULT_PLAYER.posY,
        rotation: gameDefaults_1.DEFAULT_PLAYER.rotation,
        lastPositionAt: gameDefaults_1.DEFAULT_PLAYER.lastPositionAt,
        level,
        exp: gameDefaults_1.DEFAULT_PLAYER.exp,
        expToNext: gameDefaults_1.DEFAULT_PLAYER.expToNext,
        damage: gameDefaults_1.DEFAULT_PLAYER.damage,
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
exports.getOrCreatePlayer = getOrCreatePlayer;
