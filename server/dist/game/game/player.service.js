"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlayerService = void 0;
const constants_1 = require("../config/constants");
const utils_1 = require("./utils");
class PlayerService {
    constructor(db, broadcast) {
        this.db = db;
        this.broadcast = broadcast;
    }
    async savePlayerPosition(entry, dbOverride) {
        if (!entry)
            return;
        const db = dbOverride ?? this.db;
        const sectorId = entry.sectorId && /^L[1-5]-0[1-5]$/.test(entry.sectorId) ? entry.sectorId : null;
        try {
            await db.pool.query(`UPDATE players SET "posX" = $1, "posY" = $2, rotation = $3, "sectorId" = $4, "lastPositionAt" = $5, "updatedAt" = $5 WHERE "userId" = $6`, [entry.x, entry.y, entry.rotation, sectorId, new Date(), entry.userId]);
        }
        catch (err) {
            console.error("Failed to persist player position:", err);
        }
    }
    startSpawnImmunityCountdownIfNeeded(entry, userId, presence) {
        if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
            return;
        const now = Date.now();
        entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
        presence.setEntry(userId, entry);
        this.broadcast.sendSelfUpdate(userId, {
            serverTime: now,
            invulnerableUntil: entry.invulnerableUntil,
        });
    }
    async awardPlayerExp(userId, amount, shipChoice, dbOverride) {
        if (!amount)
            return null;
        const db = dbOverride ?? this.db;
        const monsterKey = (0, utils_1.normalizeMonsterChoice)(shipChoice);
        const player = await db.getPlayerByUserId(userId);
        if (!player)
            return null;
        const progress = player.monsterProgress || {};
        const stored = (0, utils_1.getMonsterProgressEntry)(progress, monsterKey);
        const previousLevel = (0, utils_1.clampLevel)(Number(stored?.level ?? player.level) || 1);
        let level = previousLevel;
        let exp = Number(stored?.exp ?? player.exp) || 0;
        let expToNext = (0, utils_1.expToNextLevel)(level);
        const MAX_PLAYER_LEVEL = 100;
        if (level < MAX_PLAYER_LEVEL) {
            exp += amount;
            while (level < MAX_PLAYER_LEVEL && exp >= expToNext) {
                exp -= expToNext;
                level = (0, utils_1.clampLevel)(level + 1);
                expToNext = (0, utils_1.expToNextLevel)(level);
            }
            if (level >= MAX_PLAYER_LEVEL) {
                level = MAX_PLAYER_LEVEL;
                exp = 0;
                expToNext = (0, utils_1.expToNextLevel)(level);
            }
        }
        else {
            level = MAX_PLAYER_LEVEL;
            exp = 0;
            expToNext = (0, utils_1.expToNextLevel)(level);
        }
        const stats = (0, utils_1.playerStatsForLevel)(level, monsterKey);
        const leveledUp = level > previousLevel;
        const health = leveledUp
            ? stats.maxHealth
            : Math.min(Number(stored?.health) || stats.maxHealth, stats.maxHealth);
        const nextProgress = {
            ...progress,
            [monsterKey]: {
                level,
                exp,
                expToNext,
                maxHealth: stats.maxHealth,
                damage: stats.damage,
                health,
            },
        };
        let nextResources = player.resources || { scrap: 0, tokens: 0 };
        const BASE_ENERGY_CAP = 10;
        if (leveledUp) {
            const energyCap = BASE_ENERGY_CAP + Math.floor(Math.max(0, level - 1) / 3);
            nextResources = {
                scrap: energyCap,
                tokens: Number(nextResources.tokens ?? 0) || 0,
            };
            await db.updatePlayer(userId, {
                level,
                exp,
                expToNext,
                maxHealth: stats.maxHealth,
                damage: stats.damage,
                monsterProgress: nextProgress,
                resources: nextResources,
            });
        }
        else {
            await db.updatePlayer(userId, {
                level,
                exp,
                expToNext,
                maxHealth: stats.maxHealth,
                damage: stats.damage,
                monsterProgress: nextProgress,
            });
        }
        const out = {
            level,
            exp,
            expToNext,
            maxHealth: stats.maxHealth,
            damage: stats.damage,
            previousLevel,
        };
        if (leveledUp) {
            out.health = stats.maxHealth;
            out.resources = nextResources;
        }
        return out;
    }
}
exports.PlayerService = PlayerService;
