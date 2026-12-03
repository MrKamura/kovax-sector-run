"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LifecycleHandler = void 0;
const utils_1 = require("../utils");
const constants_1 = require("../../config/constants");
const keeperBase_1 = require("../../shared/keeperBase");
/**
 * Lifecycle-specific message handlers extracted from MessageHandlerService
 * Handles player_dead, respawn, respawn_vengeance, update, and tutorial_complete message types
 */
class LifecycleHandler {
    constructor(services) {
        this.services = services;
    }
    /**
     * Handle player death
     */
    async handlePlayerDead(user, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry || entry.isDead)
            return;
        entry.isDead = true;
        entry.updatedAt = Date.now();
        services.presence.setEntry(user.id, entry);
        if (entry.sectorId)
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        const sector = entry.sectorId ? services.sectorService.sectors.get(entry.sectorId) : null;
        const grade = sector?.grade ?? 1;
        const basePercent = (0, utils_1.randInt)(constants_1.DEATH_PENALTY_BASE_PERCENT_MIN, constants_1.DEATH_PENALTY_BASE_PERCENT_MAX);
        const sectorPercent = constants_1.PVE_DEATH_PENALTY_PERCENT_BY_GRADE[grade] ?? constants_1.PVE_DEATH_PENALTY_PERCENT_BY_GRADE[1];
        const penaltyPercent = Math.min(100, basePercent + sectorPercent);
        try {
            const playerRow = await services.db.getPlayerByUserId(user.id);
            if (!playerRow)
                return;
            const resources = playerRow.resources || { scrap: 0, tokens: 0 };
            const tokens = Number(resources.tokens ?? 0) || 0;
            const progress = playerRow.monsterProgress || {};
            const monsterKey = (0, utils_1.normalizeMonsterChoice)(entry.shipChoice);
            const stored = (0, utils_1.getMonsterProgressEntry)(progress, monsterKey) || {};
            const exp = Number(stored.exp ?? playerRow.exp ?? 0) || 0;
            const level = Number(stored.level ?? 1) || 1;
            const percent = Math.max(0, Math.min(100, penaltyPercent)) / 100;
            let lostExp = Math.floor(exp * percent);
            let lostTokens = Math.floor(tokens * percent);
            if (exp > 0 && lostExp === 0)
                lostExp = 1;
            if (tokens > 0 && lostTokens === 0)
                lostTokens = 1;
            const newExp = Math.max(0, exp - lostExp);
            const newTokens = Math.max(0, tokens - lostTokens);
            const nextResources = {
                ...resources,
                tokens: newTokens,
            };
            const nextProgress = {
                ...progress,
                [monsterKey]: { ...stored, exp: newExp },
            };
            await services.db.updatePlayer(user.id, {
                resources: nextResources,
                monsterProgress: nextProgress,
            });
            entry.level = level;
            services.presence.setEntry(user.id, entry);
            services.broadcast.sendPlayerUpdate(user.id, {
                level,
                exp: newExp,
                expToNext: (0, utils_1.expToNextLevel)(level),
                resources: nextResources,
            }, services.presence);
            if (services.tournament)
                void services.tournament.recordDeath(user.id, false);
            services.broadcast.sendDeathUpdate(user.id, {
                lostExp,
                lostTokens,
                expPercent: penaltyPercent,
                tokenPercent: penaltyPercent,
                killedBy: "Мобы",
                killedByUserId: 0,
            }, services.presence);
            // Проваливаем PvP квест, если игрок умер от мобов (в PvP квесте нельзя умирать)
            if (entry.sectorId) {
                try {
                    await services.quest.failPvpQuest(user.id, entry.sectorId);
                    // Убираем флаг hasPvpQuest при провале квеста
                    if (entry.hasPvpQuest) {
                        entry.hasPvpQuest = false;
                        services.presence.setEntry(user.id, entry);
                        services.broadcast.broadcastPresence(entry.sectorId, services.presence);
                    }
                    // Отправляем сообщение о провале квеста
                    const sector = services.sectorService.sectors.get(entry.sectorId);
                    const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                    const chatEntry = {
                        id: `quest-pvp-failed-mob-${Date.now()}-${user.id}`,
                        userId: user.id,
                        nickname: "Система",
                        text: `${entry.nickname ?? `Пилот ${user.id}`}, PvP квест провален в ${sectorName} (смерть от мобов). Попробуйте еще раз!`,
                        createdAt: Date.now(),
                    };
                    await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                    services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                }
                catch (err) {
                    console.error("Failed to fail PvP quest on PvE death:", err);
                }
            }
        }
        catch (err) {
            console.error("Failed to apply PvE death penalty:", err);
        }
    }
    /**
     * Handle player respawn (regular or vengeance)
     */
    async handleRespawn(user, message, socket, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        const isVengeance = message.type === "respawn_vengeance";
        const vengeanceTargetUserId = isVengeance ? Number(message.killedByUserId) : null;
        const sector = services.sectorService.sectors.get(entry.sectorId) ?
            services.sectorService.sectors.get(entry.sectorId)
            : services.sectorService.findOrCreateSector(1, undefined, services.presence);
        entry.sectorId = sector.id;
        // Используем Math.random() для более случайного распределения при респавне
        const margin = 50;
        const spawnX = margin + Math.random() * (sector.config.width - margin * 2);
        const spawnY = margin + Math.random() * (sector.config.height - margin * 2);
        const rotation = 0;
        const monsterKey = (0, utils_1.normalizeMonsterChoice)(entry?.shipChoice);
        let level = entry.level || 1;
        let exp = 0;
        let expToNext = (0, utils_1.expToNextLevel)(level);
        let resources = { scrap: 0, tokens: 0 };
        const expRow = await services.db.getPlayerByUserId(user.id);
        if (expRow) {
            const progress = expRow.monsterProgress || {};
            const stored = (0, utils_1.getMonsterProgressEntry)(progress, monsterKey);
            if (stored) {
                level = Number(stored.level) || level;
                exp = Number(stored.exp) || 0;
                expToNext = Number(stored.expToNext) || (0, utils_1.expToNextLevel)(level);
            }
            else {
                exp = Number(expRow.exp) || 0;
                expToNext = Number(expRow.expToNext) || (0, utils_1.expToNextLevel)(level);
            }
            resources = {
                scrap: Number(expRow.resources?.scrap ?? 0) || 0,
                tokens: Number(expRow.resources?.tokens ?? 0) || 0,
            };
        }
        const stats = (0, utils_1.playerStatsForLevel)(level, monsterKey);
        const energyCap = (0, utils_1.energyCapForLevel)(level);
        const nextResources = { scrap: energyCap, tokens: Number(resources.tokens || 0) };
        const progress = expRow ? expRow.monsterProgress || {} : {};
        const nextProgress = {
            ...progress,
            [monsterKey]: {
                level,
                exp,
                expToNext,
                maxHealth: stats.maxHealth,
                damage: stats.damage,
                health: stats.maxHealth,
            },
        };
        await services.db.updatePlayer(user.id, {
            posX: spawnX,
            posY: spawnY,
            rotation,
            sectorId: sector.id,
            lastPositionAt: new Date(),
            lastHealthAt: new Date(),
            health: stats.maxHealth,
            resources: nextResources,
            monsterProgress: nextProgress,
        });
        const invulnerableUntil = Date.now() + 10000;
        const zone = sector.world.safeZone;
        const initialInSafeZone = zone &&
            zone.expiresAt > Date.now() &&
            services.sectorService.isInsideSafeZone(zone, spawnX, spawnY);
        entry.x = spawnX;
        entry.y = spawnY;
        entry.rotation = rotation;
        entry.health = stats.maxHealth;
        entry.maxHealth = stats.maxHealth;
        entry.level = level;
        entry.invulnerableUntil = invulnerableUntil;
        entry.isDead = false;
        entry.updatedAt = Date.now();
        entry.wasInSafeZone = !!initialInSafeZone;
        if (isVengeance && Number.isFinite(vengeanceTargetUserId) && vengeanceTargetUserId > 0) {
            entry.vengeanceTargetUserId = vengeanceTargetUserId;
            entry.vengeanceExpiresAt = Date.now() + constants_1.VENGEANCE_DURATION_MS;
            entry.huntedByUserId = undefined;
            entry.huntedExpiresAt = undefined;
        }
        else {
            entry.vengeanceTargetUserId = undefined;
            entry.vengeanceExpiresAt = undefined;
        }
        services.presence.setEntry(user.id, entry);
        const sockets = services.presence.getSockets(user.id);
        if (sockets) {
            for (const s of sockets) {
                s.sectorId = sector.id;
            }
        }
        if (entry.vengeanceExpiresAt && entry.vengeanceTargetUserId) {
            const targetUserId = entry.vengeanceTargetUserId;
            const targetEntry = services.presence.getEntry(targetUserId);
            const targetSector = targetEntry?.sectorId
                ? services.sectorService.sectors.get(targetEntry.sectorId)
                : null;
            services.broadcast.sendSelfUpdate(user.id, {
                vengeance: {
                    targetUserId,
                    targetNickname: targetEntry?.nickname ?? `Пилот ${targetUserId}`,
                    expiresAt: entry.vengeanceExpiresAt,
                    targetSectorId: targetEntry?.sectorId ?? null,
                    targetSectorName: targetSector?.name ?? null,
                },
                hunted: null,
            }, services.presence);
            if (targetEntry) {
                targetEntry.huntedByUserId = user.id;
                targetEntry.huntedExpiresAt = entry.vengeanceExpiresAt;
                targetEntry.updatedAt = Date.now();
                services.presence.setEntry(targetUserId, targetEntry);
                const huntedPayload = {
                    hunted: {
                        hunterUserId: user.id,
                        hunterNickname: entry.nickname ?? `Пилот ${user.id}`,
                        expiresAt: entry.vengeanceExpiresAt,
                    },
                };
                services.broadcast.sendSelfUpdate(targetUserId, huntedPayload, services.presence);
                if (targetEntry.sectorId)
                    services.broadcast.broadcastPresence(targetEntry.sectorId, services.presence);
            }
        }
        if (entry.huntedExpiresAt && entry.huntedByUserId && entry.huntedExpiresAt > Date.now()) {
            const hunterEntry = services.presence.getEntry(entry.huntedByUserId);
            services.broadcast.sendSelfUpdate(user.id, {
                hunted: {
                    hunterUserId: entry.huntedByUserId,
                    hunterNickname: hunterEntry?.nickname ?? `Пилот ${entry.huntedByUserId}`,
                    expiresAt: entry.huntedExpiresAt,
                },
            }, services.presence);
        }
        try {
            const messages = await services.chat.loadChatHistory("sector", sector.id, services.db);
            const socks = services.presence.getSockets(user.id);
            if (socks) {
                const payload = JSON.stringify({
                    type: "chat_history",
                    scope: "sector",
                    sectorId: sector.id,
                    messages,
                });
                for (const s of socks) {
                    if (s.readyState === 1)
                        s.send(payload);
                }
            }
        }
        catch {
            // ignore
        }
        services.broadcast.broadcastPresence(sector.id, services.presence);
        services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        services.broadcast.sendPlayerUpdate(user.id, {
            level,
            exp,
            expToNext,
            maxHealth: stats.maxHealth,
            damage: stats.damage,
            health: stats.maxHealth,
            resources: nextResources,
            posX: spawnX,
            posY: spawnY,
            rotation,
            lastPositionAt: new Date().toISOString(),
        }, services.presence);
        services.broadcast.sendSelfUpdate(user.id, { serverTime: Date.now(), invulnerableUntil }, services.presence);
    }
    /**
     * Helper to start spawn immunity if needed
     */
    startSpawnImmunityIfNeeded(entry, userId, services) {
        if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
            return;
        const now = Date.now();
        entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
        services.presence.setEntry(userId, entry);
        services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
    }
    /**
     * Handle player update (position, rotation, etc.)
     */
    async handleUpdate(user, message, services) {
        const next = services.presence.getEntry(user.id);
        if (!next)
            return;
        this.startSpawnImmunityIfNeeded(next, user.id, services);
        const newX = Number.isFinite(Number(message.x)) ? Number(message.x) : next.x;
        const newY = Number.isFinite(Number(message.y)) ? Number(message.y) : next.y;
        const moved = newX !== next.x || newY !== next.y;
        if (moved)
            this.startSpawnImmunityIfNeeded(next, user.id, services);
        next.x = newX;
        next.y = newY;
        next.rotation = Number.isFinite(Number(message.rotation)) ? Number(message.rotation) : next.rotation;
        next.shipChoice = keeperBase_1.BASE_KEEPER_ID;
        const level = Number(message.level);
        const health = Number(message.health);
        const maxHealth = Number(message.maxHealth);
        const firingAt = message.firingAt == null ? null : Number(message.firingAt ?? 0);
        if (Number.isFinite(health) && health >= 0)
            next.health = health;
        if (Number.isFinite(maxHealth) && maxHealth > 0)
            next.maxHealth = maxHealth;
        if (Number.isFinite(level) && level > 0)
            next.level = level;
        next.firingAt = Number.isFinite(firingAt) ? firingAt : null;
        next.updatedAt = Date.now();
        services.presence.setEntry(user.id, next);
        if (next.sectorId)
            services.broadcast.broadcastPresence(next.sectorId, services.presence);
        const now = Date.now();
        if (now - next.lastSavedAt > 2000) {
            next.lastSavedAt = now;
            void services.player.savePlayerPosition(next, services.db);
        }
    }
    /**
     * Handle tutorial completion
     */
    async handleTutorialComplete(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        const durationMs = Math.min(15000, Math.max(5000, Number(message.durationMs) || 10000));
        entry.invulnerableUntil = Date.now() + durationMs;
        services.presence.setEntry(user.id, entry);
        if (entry.sectorId)
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        services.broadcast.sendSelfUpdate(user.id, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
    }
}
exports.LifecycleHandler = LifecycleHandler;
