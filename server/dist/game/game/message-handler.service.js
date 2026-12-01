"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageHandlerService = void 0;
const constants_1 = require("../config/constants");
const utils_1 = require("./utils");
const constants_2 = require("../config/constants");
const combat_handler_1 = require("./handlers/combat.handler");
const appearance_util_1 = require("./appearance.util");
const keeperAppearance_1 = require("../shared/keeperAppearance");
const keeperBase_1 = require("../shared/keeperBase");
function startSpawnImmunityIfNeeded(entry, userId, services) {
    if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
        return;
    const now = Date.now();
    entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
    services.presence.setEntry(userId, entry);
    services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
}
/**
 * Handles all WebSocket message types from the game client.
 * Each branch corresponds to message.type.
 * Dependencies are injected once via the constructor (server/container.ts).
 */
class MessageHandlerService {
    constructor(presence, sectorService, broadcast, chat, player, quest, tournament, db) {
        this.services = { presence, sectorService, broadcast, chat, player, quest, tournament, db };
    }
    async handle(user, message, socket) {
        const services = this.services;
        if (message.type === "update") {
            await this.handleUpdate(user, message, services);
            return;
        }
        if (message.type === "player_dead") {
            await this.handlePlayerDead(user, services);
            return;
        }
        if (message.type === "respawn" || message.type === "respawn_vengeance") {
            await this.handleRespawn(user, message, socket, services);
            return;
        }
        if (message.type === "use_black_hole") {
            await this.handleUseBlackHole(user, message, services);
            return;
        }
        if (message.type === "travel_lower_grade") {
            await this.handleTravelLowerGrade(user, message, services);
            return;
        }
        if (message.type === "pickup_collect") {
            await this.handlePickupCollect(user, message, services);
            return;
        }
        if (message.type === "skill_immunity") {
            this.handleSkillImmunity(user, message, services);
            return;
        }
        if (message.type === "skill_healing") {
            this.handleSkillHealing(user, message, services);
            return;
        }
        if (message.type === "skill_fury") {
            this.handleSkillFury(user, message, services);
            return;
        }
        if (message.type === "skill_gravity_pit") {
            this.handleSkillGravityPit(user, message, services);
            return;
        }
        if (message.type === "skill_teleport") {
            this.handleSkillTeleport(user, message, socket, services);
            return;
        }
        if (message.type === "enemy_hit") {
            const combatHandler = new combat_handler_1.CombatHandler(services);
            await combatHandler.handleEnemyHit(user, message, services);
            return;
        }
        if (message.type === "player_hit") {
            const combatHandler = new combat_handler_1.CombatHandler(services);
            await combatHandler.handlePlayerHit(user, message, services);
            return;
        }
        if (message.type === "start_quest") {
            await this.handleStartQuest(user, message, services);
            return;
        }
        if (message.type === "cancel_quest") {
            await this.handleCancelQuest(user, message, services);
            return;
        }
        if (message.type === "asteroid_destroy") {
            this.handleAsteroidDestroy(user, message, services);
            return;
        }
        if (message.type === "chat_message") {
            await this.handleChatMessage(user, message, services);
            return;
        }
        if (message.type === "chat_history_request") {
            await this.handleChatHistoryRequest(user, message, socket, services);
            return;
        }
        if (message.type === "tournament_leaderboard") {
            await this.handleTournamentLeaderboard(user, message, socket, services);
            return;
        }
        if (message.type === "request_exit") {
            this.handleRequestExit(user, socket, services);
            return;
        }
        if (message.type === "disconnect") {
            socket.close(1000);
            return;
        }
        if (message.type === "tutorial_complete") {
            this.handleTutorialComplete(user, message, services);
            return;
        }
    }
    handleTutorialComplete(user, message, services) {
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
    async handleUpdate(user, message, services) {
        const next = services.presence.getEntry(user.id);
        if (!next)
            return;
        startSpawnImmunityIfNeeded(next, user.id, services);
        const newX = Number.isFinite(Number(message.x)) ? Number(message.x) : next.x;
        const newY = Number.isFinite(Number(message.y)) ? Number(message.y) : next.y;
        const moved = newX !== next.x || newY !== next.y;
        if (moved)
            startSpawnImmunityIfNeeded(next, user.id, services);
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
        const basePercent = (0, utils_1.randInt)(constants_2.DEATH_PENALTY_BASE_PERCENT_MIN, constants_2.DEATH_PENALTY_BASE_PERCENT_MAX);
        const sectorPercent = constants_2.PVE_DEATH_PENALTY_PERCENT_BY_GRADE[grade] ?? constants_2.PVE_DEATH_PENALTY_PERCENT_BY_GRADE[1];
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
    async handleRespawn(user, message, socket, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        const isVengeance = message.type === "respawn_vengeance";
        const vengeanceTargetUserId = isVengeance ? Number(message.killedByUserId) : null;
        const sector = services.sectorService.sectors.get(entry.sectorId) ??
            services.sectorService.findOrCreateSector(1, undefined, services.presence);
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
            entry.vengeanceExpiresAt = Date.now() + constants_2.VENGEANCE_DURATION_MS;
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
    async handleUseBlackHole(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = services.sectorService.sectors.get(entry.sectorId);
        const holes = Array.isArray(sector?.world.blackHoles) ? sector.world.blackHoles : [];
        if (!sector || holes.length === 0)
            return;
        const blackHoleId = message.blackHoleId;
        let hole = typeof blackHoleId === "string" && holes.find((h) => h.id === blackHoleId);
        if (!hole) {
            const now = Date.now();
            let nearestDist = Infinity;
            for (const h of holes) {
                if (h.expiresAt <= now || (h.appearsAt ?? 0) > now)
                    continue;
                const dist = Math.hypot(entry.x - h.x, entry.y - h.y);
                if (dist <= 90 && dist < nearestDist) {
                    nearestDist = dist;
                    hole = h;
                }
            }
        }
        const now = Date.now();
        if (!hole || hole.expiresAt <= now || (hole.appearsAt ?? 0) > now)
            return;
        const dx = entry.x - hole.x;
        const dy = entry.y - hole.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 90)
            return;
        const targetSectorId = hole.targetSectorId;
        const targetLevel = Number(hole.targetLevel);
        if (targetSectorId === entry.sectorId)
            return;
        const requiredLevel = constants_2.MIN_PLAYER_LEVEL_FOR_SECTOR_LEVEL[targetLevel] ?? 1;
        const playerLevel = entry.level ?? 1;
        if (playerLevel < requiredLevel)
            return;
        const holeId = hole.id;
        sector.world.blackHoles = sector.world.blackHoles.filter((h) => h.id !== holeId);
        services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        if (targetSectorId && Number.isFinite(targetLevel)) {
            await this.movePlayerToSectorById(user.id, targetSectorId, targetLevel, services);
            return;
        }
        await this.movePlayerToSector(user.id, sector.level, services);
    }
    /** Free UI travel: same sector level, strictly lower grade (color) — no black hole required. */
    async handleTravelLowerGrade(user, message, services) {
        const reply = (ok, error, sectorId) => {
            const sockets = services.presence.getSockets(user.id);
            if (!sockets)
                return;
            const payload = JSON.stringify({
                type: "travel_lower_grade_result",
                ok,
                error: error ?? null,
                sectorId: sectorId ?? null,
            });
            for (const s of sockets) {
                if (s.readyState === 1) {
                    try {
                        s.send(payload);
                    }
                    catch {
                        /* ignore */
                    }
                }
            }
        };
        const entry = services.presence.getEntry(user.id);
        if (!entry) {
            reply(false, "Нет присутствия");
            return;
        }
        if (entry.isDead) {
            reply(false, "Нельзя перемещаться, пока вы мертвы");
            return;
        }
        const COOLDOWN_MS = 5000;
        const now = Date.now();
        if (entry.lastLowerGradeTravelAt && now - entry.lastLowerGradeTravelAt < COOLDOWN_MS) {
            reply(false, "Подождите пару секунд");
            return;
        }
        const current = services.sectorService.sectors.get(entry.sectorId);
        if (!current) {
            reply(false, "Текущий сектор не найден");
            return;
        }
        const gradeFromId = (id) => {
            const m = id.match(/-0?(\d)$/);
            return Math.max(1, Math.min(5, m ? parseInt(m[1], 10) : 1));
        };
        const currentGrade = current.grade ?? gradeFromId(current.id);
        if (currentGrade <= 1) {
            reply(false, "Вы уже в самом низком грейде");
            return;
        }
        let targetGrade = Number(message.targetGrade);
        const targetSectorIdRaw = typeof message.targetSectorId === "string" ? message.targetSectorId : null;
        let target = targetSectorIdRaw && services.sectorService.sectors.get(targetSectorIdRaw)
            ? services.sectorService.sectors.get(targetSectorIdRaw)
            : null;
        if (target) {
            targetGrade = target.grade ?? gradeFromId(target.id);
        }
        else if (Number.isFinite(targetGrade) && targetGrade >= 1 && targetGrade < currentGrade) {
            target = services.sectorService.getSectorByLevelAndGrade(current.level, targetGrade);
        }
        if (!target) {
            reply(false, "Целевой сектор не найден");
            return;
        }
        if (target.id === current.id) {
            reply(false, "Вы уже в этом секторе");
            return;
        }
        if (target.level !== current.level) {
            reply(false, "Можно переходить только в пределах того же уровня сектора");
            return;
        }
        const tg = target.grade ?? gradeFromId(target.id);
        if (tg >= currentGrade || tg < 1) {
            reply(false, "Доступны только сектора меньшего грейда");
            return;
        }
        entry.lastLowerGradeTravelAt = now;
        services.presence.setEntry(user.id, entry);
        await this.movePlayerToSectorById(user.id, target.id, target.level, services);
        reply(true, undefined, target.id);
    }
    async movePlayerToSector(userId, nextLevel, services) {
        const entry = services.presence.getEntry(userId);
        if (!entry)
            return;
        const previousSector = entry.sectorId ? services.sectorService.sectors.get(entry.sectorId) : null;
        const targetSector = services.sectorService.findOrCreateSector(nextLevel, previousSector?.id, services.presence);
        // При переходе в другой сектор удаляем все активные квесты текущего сектора
        if (previousSector && previousSector.id !== targetSector.id) {
            try {
                // Убираем флаг hasPvpQuest при переходе в другой сектор
                if (entry.hasPvpQuest) {
                    entry.hasPvpQuest = false;
                    services.presence.setEntry(userId, entry);
                    services.broadcast.broadcastPresence(previousSector.id, services.presence);
                }
                // Удаляем все активные квесты текущего сектора (без questType = удалить все типы)
                await services.quest.cancelQuest(userId, previousSector.id);
            }
            catch (err) {
                console.error("Failed to cancel quest on sector change:", err);
            }
        }
        // Проверяем активные квесты для нового сектора (не создаем автоматически)
        try {
            const allActiveQuests = await services.quest.getAllActiveQuests(userId, targetSector.id);
            const sectorName = services.sectorService.getSectorDisplayName(targetSector);
            const sockets = services.presence.getSockets(userId);
            if (allActiveQuests.length > 0 && sockets) {
                // Отправляем все активные квесты
                for (const activeQuest of allActiveQuests) {
                    const questWithName = { ...activeQuest, sectorName };
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        sectorId: targetSector.id,
                        sectorName: sectorName,
                        available: true,
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
            else if (sockets) {
                // Если активных квестов нет, отправляем информацию о секторе
                const questInfo = await services.quest.getQuestInfo(userId, targetSector.id);
                const payload = JSON.stringify({
                    type: "quest_progress",
                    quest: null,
                    available: questInfo.available,
                    sectorId: targetSector.id,
                    sectorName: sectorName,
                    completedAt: questInfo.completedAt,
                    timeUntilReset: questInfo.timeUntilReset,
                });
                for (const s of sockets) {
                    if (s.readyState === 1) {
                        try {
                            s.send(payload);
                        }
                        catch {
                            // ignore
                        }
                    }
                }
            }
        }
        catch (err) {
            console.error("Failed to load quests on sector change:", err);
        }
        // Используем Math.random() для более случайного распределения при переходе между секторами
        const margin = 50;
        const spawnX = margin + Math.random() * (targetSector.config.width - margin * 2);
        const spawnY = margin + Math.random() * (targetSector.config.height - margin * 2);
        const zone = targetSector.world.safeZone;
        const initialInSafeZone = zone &&
            zone.expiresAt > Date.now() &&
            services.sectorService.isInsideSafeZone(zone, spawnX, spawnY);
        entry.sectorId = targetSector.id;
        entry.x = spawnX;
        entry.y = spawnY;
        entry.rotation = 0;
        entry.invulnerableUntil = Date.now() + 10000;
        entry.updatedAt = Date.now();
        entry.wasInSafeZone = !!initialInSafeZone;
        services.presence.setEntry(userId, entry);
        const sockets = services.presence.getSockets(userId);
        if (sockets)
            for (const s of sockets)
                s.sectorId = targetSector.id;
        if (previousSector) {
            services.broadcast.broadcastPresence(previousSector.id, services.presence);
            services.broadcast.broadcastWorld(previousSector.id, services.sectorService, services.presence);
        }
        services.broadcast.broadcastPresence(targetSector.id, services.presence);
        services.broadcast.broadcastWorld(targetSector.id, services.sectorService, services.presence);
        services.broadcast.notifyHuntersOfTargetSectorChange(userId, services.presence, services.sectorService);
        services.broadcast.sendPlayerUpdate(userId, { posX: spawnX, posY: spawnY, rotation: 0, lastPositionAt: new Date().toISOString() }, services.presence);
        services.broadcast.sendSelfUpdate(userId, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
        try {
            const messages = await services.chat.loadChatHistory("sector", targetSector.id, services.db);
            const socks = services.presence.getSockets(userId);
            if (socks) {
                const payload = JSON.stringify({ type: "chat_history", scope: "sector", sectorId: targetSector.id, messages });
                for (const s of socks)
                    if (s.readyState === 1)
                        s.send(payload);
            }
        }
        catch {
            // ignore
        }
        try {
            await services.db.updatePlayer(userId, {
                posX: spawnX,
                posY: spawnY,
                rotation: 0,
                sectorId: targetSector.id,
                lastPositionAt: new Date(),
            });
        }
        catch (err) {
            console.error("Failed to persist sector travel:", err);
        }
    }
    async movePlayerToSectorById(userId, targetSectorId, fallbackLevel, services) {
        const entry = services.presence.getEntry(userId);
        if (!entry)
            return;
        const previousSector = services.sectorService.sectors.get(entry.sectorId);
        const targetSector = services.sectorService.sectors.get(targetSectorId) ??
            services.sectorService.createSector(Number.isFinite(fallbackLevel) ? fallbackLevel : previousSector?.level ?? 1);
        // Отменяем квест при переходе в другой сектор
        if (previousSector && previousSector.id !== targetSectorId) {
            try {
                // Убираем флаг hasPvpQuest при переходе в другой сектор
                if (entry.hasPvpQuest) {
                    entry.hasPvpQuest = false;
                    services.presence.setEntry(userId, entry);
                    services.broadcast.broadcastPresence(previousSector.id, services.presence);
                }
                await services.quest.cancelQuest(userId, previousSector.id);
            }
            catch (err) {
                console.error("Failed to cancel quest on sector change:", err);
            }
        }
        // Проверяем активные квесты для нового сектора (не создаем автоматически)
        try {
            const allActiveQuests = await services.quest.getAllActiveQuests(userId, targetSector.id);
            const sectorName = services.sectorService.getSectorDisplayName(targetSector);
            const sockets = services.presence.getSockets(userId);
            if (allActiveQuests.length > 0 && sockets) {
                // Отправляем все активные квесты
                for (const activeQuest of allActiveQuests) {
                    const questWithName = { ...activeQuest, sectorName };
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        sectorId: targetSector.id,
                        sectorName: sectorName,
                        available: true,
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
            else if (sockets) {
                // Если активных квестов нет, отправляем информацию о секторе
                const questInfo = await services.quest.getQuestInfo(userId, targetSector.id);
                const payload = JSON.stringify({
                    type: "quest_progress",
                    quest: null,
                    available: questInfo.available,
                    sectorId: targetSector.id,
                    sectorName: sectorName,
                    completedAt: questInfo.completedAt,
                    timeUntilReset: questInfo.timeUntilReset,
                });
                for (const s of sockets) {
                    if (s.readyState === 1) {
                        try {
                            s.send(payload);
                        }
                        catch {
                            // ignore
                        }
                    }
                }
            }
        }
        catch (err) {
            console.error("Failed to load quests on sector change:", err);
        }
        // Используем Math.random() для более случайного распределения при переходе между секторами
        const margin = 50;
        const spawnX = margin + Math.random() * (targetSector.config.width - margin * 2);
        const spawnY = margin + Math.random() * (targetSector.config.height - margin * 2);
        const zone = targetSector.world.safeZone;
        const initialInSafeZone = zone &&
            zone.expiresAt > Date.now() &&
            services.sectorService.isInsideSafeZone(zone, spawnX, spawnY);
        entry.sectorId = targetSector.id;
        entry.x = spawnX;
        entry.y = spawnY;
        entry.rotation = 0;
        entry.invulnerableUntil = Date.now() + 10000;
        entry.updatedAt = Date.now();
        entry.wasInSafeZone = !!initialInSafeZone;
        services.presence.setEntry(userId, entry);
        const sockets = services.presence.getSockets(userId);
        if (sockets)
            for (const s of sockets)
                s.sectorId = targetSector.id;
        if (previousSector) {
            services.broadcast.broadcastPresence(previousSector.id, services.presence);
            services.broadcast.broadcastWorld(previousSector.id, services.sectorService, services.presence);
        }
        services.broadcast.broadcastPresence(targetSector.id, services.presence);
        services.broadcast.broadcastWorld(targetSector.id, services.sectorService, services.presence);
        services.broadcast.notifyHuntersOfTargetSectorChange(userId, services.presence, services.sectorService);
        services.broadcast.sendPlayerUpdate(userId, { posX: spawnX, posY: spawnY, rotation: 0, lastPositionAt: new Date().toISOString() }, services.presence);
        services.broadcast.sendSelfUpdate(userId, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
        try {
            const messages = await services.chat.loadChatHistory("sector", targetSector.id, services.db);
            const socks = services.presence.getSockets(userId);
            if (socks) {
                const payload = JSON.stringify({ type: "chat_history", scope: "sector", sectorId: targetSector.id, messages });
                for (const s of socks)
                    if (s.readyState === 1)
                        s.send(payload);
            }
        }
        catch {
            // ignore
        }
        // Проверяем активные квесты для нового сектора (не создаем автоматически)
        try {
            const allActiveQuests = await services.quest.getAllActiveQuests(userId, targetSector.id);
            const sectorName = services.sectorService.getSectorDisplayName(targetSector);
            const socks = services.presence.getSockets(userId);
            if (allActiveQuests.length > 0 && socks) {
                // Отправляем все активные квесты
                for (const activeQuest of allActiveQuests) {
                    const questWithName = { ...activeQuest, sectorName };
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        sectorId: targetSector.id,
                        sectorName: sectorName,
                        available: true,
                    });
                    for (const s of socks) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
            else if (socks) {
                // Если активных квестов нет, отправляем информацию о секторе
                const questInfo = await services.quest.getQuestInfo(userId, targetSector.id);
                const payload = JSON.stringify({
                    type: "quest_progress",
                    quest: null,
                    available: questInfo.available,
                    sectorId: targetSector.id,
                    sectorName: sectorName,
                    completedAt: questInfo.completedAt,
                    timeUntilReset: questInfo.timeUntilReset,
                });
                for (const s of socks) {
                    if (s.readyState === 1) {
                        try {
                            s.send(payload);
                        }
                        catch {
                            // ignore
                        }
                    }
                }
            }
        }
        catch (err) {
            console.error("Failed to load quests on sector change:", err);
        }
        try {
            await services.db.updatePlayer(userId, {
                posX: spawnX,
                posY: spawnY,
                rotation: 0,
                sectorId: targetSector.id,
                lastPositionAt: new Date(),
            });
        }
        catch (err) {
            console.error("Failed to persist sector travel:", err);
        }
    }
    async handlePickupCollect(user, message, services) {
        const pickupId = Number(message.pickupId);
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        if (!sector)
            return;
        const pickup = sector.world.pickups.get(pickupId);
        if (pickup) {
            sector.world.pickups.delete(pickupId);
            if (pickup.resource === "tokens" && (pickup.amount == null || pickup.amount > 0)) {
                const addTokens = Math.max(1, Number(pickup.amount) || 1);
                try {
                    const player = await services.db.getPlayerByUserId(user.id);
                    if (player) {
                        const resources = player.resources || { scrap: 0, tokens: 0 };
                        const nextResources = {
                            scrap: Number(resources.scrap ?? 0) || 0,
                            tokens: (Number(resources.tokens ?? 0) || 0) + addTokens,
                        };
                        await services.db.updatePlayer(user.id, { resources: nextResources });
                        services.broadcast.sendPlayerUpdate(user.id, { resources: nextResources }, services.presence);
                    }
                }
                catch (err) {
                    console.error("Failed to grant token pickup:", err);
                }
            }
            else if (pickup.resource !== "tokens") {
                setTimeout(() => {
                    services.sectorService.spawnPickupPublic(sector, pickup.resource, (0, utils_1.randBetween)(100, sector.config.width - 100), (0, utils_1.randBetween)(100, sector.config.height - 100));
                    services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                }, constants_2.PICKUP_RESPAWN_MS);
            }
            services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }
    }
    noteSkillPlaystyle(user, messageType, services) {
        const key = (0, keeperAppearance_1.playstyleKeyForSkillMessage)(messageType);
        if (!key)
            return;
        void (0, appearance_util_1.recordPlaystyleSkillUse)(services, user.id, key, true);
    }
    handleSkillImmunity(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        const zone = sector?.world?.safeZone;
        if (entry &&
            (!zone || zone.expiresAt <= Date.now() || !services.sectorService.isInsideSafeZone(zone, entry.x, entry.y))) {
            const durationMs = Math.min(10000, Math.max(1000, Number(message.durationMs) || 5000));
            entry.invulnerableUntil = Date.now() + durationMs;
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
            services.broadcast.sendSelfUpdate(user.id, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
            this.noteSkillPlaystyle(user, "skill_immunity", services);
        }
    }
    handleSkillHealing(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        const zone = sector?.world?.safeZone;
        if (entry &&
            (!zone || zone.expiresAt <= Date.now() || !services.sectorService.isInsideSafeZone(zone, entry.x, entry.y))) {
            const durationMs = Math.min(10000, Math.max(1000, Number(message.durationMs) || 5000));
            entry.healingExpiresAt = Date.now() + durationMs;
            entry.lastHealingRegenAt = 0;
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
            this.noteSkillPlaystyle(user, "skill_healing", services);
        }
    }
    handleSkillFury(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        const zone = sector?.world?.safeZone;
        if (entry &&
            (!zone || zone.expiresAt <= Date.now() || !services.sectorService.isInsideSafeZone(zone, entry.x, entry.y))) {
            const durationMs = Math.min(15000, Math.max(1000, Number(message.durationMs) || 7000));
            const furyDamageMult = Number(message.furyDamageMult);
            entry.furyExpiresAt = Date.now() + durationMs;
            entry.furyDamageMult = Number.isFinite(furyDamageMult) && furyDamageMult >= 1 && furyDamageMult <= 2
                ? furyDamageMult
                : constants_2.FURY_DAMAGE_MULT;
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
            this.noteSkillPlaystyle(user, "skill_fury", services);
        }
    }
    handleSkillGravityPit(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        const zone = sector?.world?.safeZone;
        if (entry &&
            sector &&
            (!zone || zone.expiresAt <= Date.now() || !services.sectorService.isInsideSafeZone(zone, entry.x, entry.y))) {
            const margin = 100;
            const x = Math.min(sector.config.width - margin, Math.max(margin, entry.x));
            const y = Math.min(sector.config.height - margin, Math.max(margin, entry.y));
            const durationMs = Math.min(15000, Math.max(2000, Number(message.durationMs) || constants_2.GRAVITY_PIT_DURATION_MS));
            const radius = Math.min(300, Math.max(80, Number(message.radius) || constants_2.GRAVITY_PIT_RADIUS));
            if (!Array.isArray(sector.world.gravityPits))
                sector.world.gravityPits = [];
            sector.world.gravityPits.push({
                id: `gp-${Date.now()}-${(0, utils_1.randInt)(100, 999)}`,
                x,
                y,
                radius,
                expiresAt: Date.now() + durationMs,
                ownerUserId: user.id,
            });
            services.broadcast.broadcastWorld(entry.sectorId, services.sectorService, services.presence);
            this.noteSkillPlaystyle(user, "skill_gravity_pit", services);
        }
    }
    handleSkillTeleport(user, message, socket, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        const zone = sector?.world?.safeZone;
        if (entry &&
            sector &&
            (!zone || zone.expiresAt <= Date.now() || !services.sectorService.isInsideSafeZone(zone, entry.x, entry.y))) {
            const width = sector.config.width;
            const height = sector.config.height;
            const margin = 120;
            const castTimeMs = Math.min(5000, Math.max(500, Number(message.durationMs) || 3000));
            this.noteSkillPlaystyle(user, "skill_teleport", services);
            setTimeout(() => {
                const current = services.presence.getEntry(user.id);
                const currentSector = current ? services.sectorService.sectors.get(current.sectorId) : null;
                if (!current || !currentSector || currentSector.id !== sector.id)
                    return;
                const x = (0, utils_1.randBetween)(margin, width - margin);
                const y = (0, utils_1.randBetween)(margin, height - margin);
                current.x = x;
                current.y = y;
                current.updatedAt = Date.now();
                services.presence.setEntry(user.id, current);
                services.broadcast.broadcastPresence(current.sectorId, services.presence);
                try {
                    socket.send(JSON.stringify({ type: "teleport_complete", x, y }));
                }
                catch {
                    // client may have disconnected
                }
            }, castTimeMs);
        }
    }
    handleAsteroidDestroy(user, message, services) {
        const asteroidId = Number(message.asteroidId);
        const entry = services.presence.getEntry(user.id);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        if (sector && sector.world.asteroids.delete(asteroidId)) {
            services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }
    }
    async handleChatMessage(user, message, services) {
        const text = String(message.text ?? "").trim();
        if (!text)
            return;
        const safeText = text.slice(0, 240);
        const scope = message.scope === "private" ? "private" : message.scope === "global" ? "global" : "sector";
        const entry = services.presence.getEntry(user.id);
        const sectorId = entry?.sectorId ?? "unknown";
        const nickname = entry?.nickname ?? user.nickname ?? `Пилот ${user.id}`;
        if (scope === "private") {
            const targetUserId = Number(message.targetUserId);
            if (!Number.isFinite(targetUserId) || targetUserId <= 0 || targetUserId === user.id)
                return;
            if (!services.presence.hasClient(targetUserId))
                return;
            const chatEntry = {
                id: `pm-${Date.now()}-${user.id}-${targetUserId}`,
                userId: user.id,
                nickname,
                text: safeText,
                createdAt: Date.now(),
                targetUserId,
            };
            await services.chat.persistChatMessage(chatEntry, "private", "", services.db, targetUserId);
            services.broadcast.sendPrivateChat(chatEntry, user.id, targetUserId, services.presence);
            return;
        }
        const chatEntry = {
            id: `${Date.now()}-${user.id}`,
            userId: user.id,
            nickname,
            text: safeText,
            createdAt: Date.now(),
        };
        await services.chat.persistChatMessage(chatEntry, scope, sectorId, services.db);
        services.broadcast.broadcastChat(chatEntry, scope, sectorId, services.presence);
    }
    async handleChatHistoryRequest(user, message, socket, services) {
        const scope = message.scope === "private" ? "private" : message.scope === "global" ? "global" : "sector";
        if (scope === "private") {
            const targetUserId = Number(message.targetUserId);
            if (!Number.isFinite(targetUserId) || targetUserId <= 0)
                return;
            const messages = await services.chat.loadChatHistory("private", undefined, services.db, user.id, targetUserId);
            try {
                socket.send(JSON.stringify({
                    type: "chat_history",
                    scope: "private",
                    targetUserId,
                    messages,
                }));
            }
            catch {
                // ignore
            }
            return;
        }
        if (scope === "global") {
            const messages = await services.chat.loadChatHistory("global", undefined, services.db);
            try {
                socket.send(JSON.stringify({
                    type: "chat_history",
                    scope: "global",
                    messages,
                }));
            }
            catch {
                // ignore
            }
            return;
        }
        const entry = services.presence.getEntry(user.id);
        const sectorId = entry?.sectorId;
        if (!sectorId)
            return;
        const messages = await services.chat.loadChatHistory("sector", sectorId, services.db);
        try {
            socket.send(JSON.stringify({
                type: "chat_history",
                scope: "sector",
                sectorId,
                messages,
            }));
        }
        catch {
            // ignore
        }
    }
    async handleTournamentLeaderboard(_user, message, socket, services) {
        const tournament = services.tournament;
        if (!tournament)
            return;
        const validCategories = [
            "rating_total",
            "rating_week",
            "pve_total_kills",
            "pve_weekly_kills",
            "pve_best_streak",
            "pve_quests_week",
            "pvp_total_kills",
            "pvp_weekly_kills",
            "pvp_best_streak",
            "pvp_revenge_week",
        ];
        const category = typeof message.category === "string" && validCategories.includes(message.category)
            ? message.category
            : "rating_total";
        const limit = Math.min(50, Math.max(10, Number(message.limit) || 50));
        const list = await tournament.getLeaderboard(category, limit);
        try {
            socket.send(JSON.stringify({
                type: "tournament_leaderboard",
                category,
                list,
            }));
        }
        catch {
            // ignore
        }
    }
    async handleStartQuest(user, message, services) {
        const presenceEntry = services.presence.getEntry(user.id);
        if (!presenceEntry?.sectorId)
            return;
        try {
            // Получаем тип квеста из сообщения (по умолчанию mob_kills)
            const questType = message.questType || "mob_kills";
            // Получаем информацию о секторе
            const sector = services.sectorService.sectors.get(presenceEntry.sectorId);
            const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
            // Проверяем, разрешены ли PvP квесты в этом секторе (белые сектора не имеют PvP квестов)
            if (questType === "pvp_kills") {
                const pvpAllowed = sector?.config?.pvpAllowed ?? false;
                if (!pvpAllowed) {
                    // Белый сектор - PvP квесты недоступны
                    const sockets = services.presence.getSockets(user.id);
                    if (sockets) {
                        const payload = JSON.stringify({
                            type: "quest_progress",
                            quest: null,
                            error: "PvP квесты недоступны в белых секторах",
                            available: false,
                        });
                        for (const s of sockets) {
                            if (s.readyState === 1) {
                                try {
                                    s.send(payload);
                                }
                                catch {
                                    // ignore
                                }
                            }
                        }
                    }
                    return;
                }
            }
            // Проверяем, есть ли уже активный квест этого типа
            const allActiveQuests = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
            const activeQuestOfType = allActiveQuests.find(q => q.questType === questType);
            if (activeQuestOfType) {
                // Добавляем название сектора
                const questWithName = { ...activeQuestOfType, sectorName };
                // Отправляем существующий квест
                const sockets = services.presence.getSockets(user.id);
                if (sockets) {
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        available: true,
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                    // Полное состояние сектора, чтобы mob-квест оставался «выполнен»
                    const mobQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                    const pvpQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                    const sectorPayload = JSON.stringify({
                        type: "quest_progress",
                        quest: null,
                        sectorId: presenceEntry.sectorId,
                        sectorName: sectorName ?? "",
                        available: mobQuestInfo.available || pvpQuestInfo.available,
                        completedAt: mobQuestInfo.completedAt ?? pvpQuestInfo.completedAt ?? null,
                        timeUntilReset: mobQuestInfo.timeUntilReset ?? pvpQuestInfo.timeUntilReset ?? null,
                        questInfo: {
                            mob_kills: mobQuestInfo,
                            pvp_kills: pvpQuestInfo,
                        },
                        activeQuests: allActiveQuests.map((q) => ({ ...q, sectorName })),
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(sectorPayload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
                // Обновляем флаг hasPvpQuest если это PvP квест
                if (questType === "pvp_kills" && !presenceEntry.hasPvpQuest) {
                    presenceEntry.hasPvpQuest = true;
                    services.presence.setEntry(user.id, presenceEntry);
                    services.broadcast.broadcastPresence(presenceEntry.sectorId, services.presence);
                }
                return;
            }
            // Создаем новый квест указанного типа
            const questProgress = await services.quest.createQuest(user.id, presenceEntry.sectorId, questType);
            if (questProgress) {
                // Добавляем название сектора
                const questWithName = { ...questProgress, sectorName };
                const sockets = services.presence.getSockets(user.id);
                if (sockets) {
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        available: true,
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                    // Полное состояние сектора (questInfo + activeQuests), чтобы mob-квест оставался «выполнен», а не сбрасывался
                    const allActiveQuestsAfter = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                    const mobQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                    const pvpQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                    const sectorPayload = JSON.stringify({
                        type: "quest_progress",
                        quest: null,
                        sectorId: presenceEntry.sectorId,
                        sectorName: sectorName ?? "",
                        available: mobQuestInfo.available || pvpQuestInfo.available,
                        completedAt: mobQuestInfo.completedAt ?? pvpQuestInfo.completedAt ?? null,
                        timeUntilReset: mobQuestInfo.timeUntilReset ?? pvpQuestInfo.timeUntilReset ?? null,
                        questInfo: {
                            mob_kills: mobQuestInfo,
                            pvp_kills: pvpQuestInfo,
                        },
                        activeQuests: allActiveQuestsAfter.map((q) => ({ ...q, sectorName })),
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(sectorPayload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
            else {
                // Квест уже выполнен сегодня в этом секторе
                const sockets = services.presence.getSockets(user.id);
                if (sockets) {
                    const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: null,
                        error: "Квест уже выполнен сегодня в этом секторе",
                        available: false,
                    });
                    for (const s of sockets) {
                        if (s.readyState === 1) {
                            try {
                                s.send(payload);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
        }
        catch (err) {
            console.error("Failed to start quest:", err);
        }
    }
    async handleCancelQuest(user, message, services) {
        const presenceEntry = services.presence.getEntry(user.id);
        if (!presenceEntry?.sectorId)
            return;
        try {
            // Получаем тип квеста из сообщения (если не указан, отменяем все - для совместимости)
            const questType = message.questType;
            // Проверяем, есть ли активный квест перед отменой
            const allActiveQuests = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
            const hasPvpQuest = allActiveQuests.some(q => q.questType === "pvp_kills");
            const questToCancel = questType ? allActiveQuests.find(q => q.questType === questType) : null;
            // Дополнительная проверка: ищем квест напрямую в БД для диагностики
            const whereClause = {
                userId: user.id,
                sectorId: presenceEntry.sectorId,
                completedAt: null,
            };
            if (questType) {
                whereClause.questType = questType;
            }
            const directQuestCheck = await services.db.getDailyQuests(whereClause);
            // Если getAllActiveQuests не нашёл квест, но он есть в БД, возможно он истёк
            if (directQuestCheck.length > 0 && allActiveQuests.length === 0) {
                for (const q of directQuestCheck) {
                    const expiresAt = new Date(q.expiresAt).getTime();
                    const now = Date.now();
                }
            }
            await services.quest.cancelQuest(user.id, presenceEntry.sectorId, questType);
            // Убираем флаг hasPvpQuest если был активный PvP квест и он был отменен
            if (questType === "pvp_kills" && hasPvpQuest && presenceEntry.hasPvpQuest) {
                presenceEntry.hasPvpQuest = false;
                services.presence.setEntry(user.id, presenceEntry);
                services.broadcast.broadcastPresence(presenceEntry.sectorId, services.presence);
            }
            // Всегда отправляем обновление клиенту, даже если не было найдено активных квестов для отмены
            // (например, квест уже был отменен ранее, но клиент все еще показывает его как активный)
            const allActiveQuestsAfterCancel = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
            const sectorName = services.sectorService.getSectorDisplayName(services.sectorService.sectors.get(presenceEntry.sectorId));
            const sockets = services.presence.getSockets(user.id);
            if (sockets) {
                const mobQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                const pvpQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                // Одно сообщение с полным состоянием сектора, чтобы клиент обновил UI атомарно (без гонки двух сообщений)
                const activeQuestsWithName = allActiveQuestsAfterCancel.map((q) => ({
                    ...q,
                    sectorName,
                }));
                const sectorPayload = JSON.stringify({
                    type: "quest_progress",
                    quest: null,
                    sectorId: presenceEntry.sectorId,
                    sectorName: sectorName,
                    available: mobQuestInfo.available || pvpQuestInfo.available,
                    completedAt: mobQuestInfo.completedAt || pvpQuestInfo.completedAt,
                    timeUntilReset: mobQuestInfo.timeUntilReset || pvpQuestInfo.timeUntilReset,
                    questInfo: {
                        mob_kills: mobQuestInfo,
                        pvp_kills: pvpQuestInfo,
                    },
                    activeQuests: activeQuestsWithName,
                });
                for (const s of sockets) {
                    if (s.readyState === 1) {
                        try {
                            s.send(sectorPayload);
                        }
                        catch {
                            // ignore
                        }
                    }
                }
            }
        }
        catch (err) {
            console.error("Failed to cancel quest:", err);
        }
    }
    handleRequestExit(user, socket, services) {
        const entry = services.presence.getEntry(user.id);
        if (entry) {
            const now = Date.now();
            entry.invulnerableUntil = Math.max(entry.invulnerableUntil || 0, now + constants_2.EXIT_GRACE_MS + 1000);
            services.presence.setEntry(user.id, entry);
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
            services.broadcast.sendSelfUpdate(user.id, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
            setTimeout(async () => {
                const current = services.presence.getEntry(user.id);
                if (current)
                    await services.player.savePlayerPosition(current, services.db);
                try {
                    socket.send(JSON.stringify({ type: "exit_ready" }));
                }
                catch {
                    // client may already be gone
                }
                socket.close(1000);
            }, constants_2.EXIT_GRACE_MS);
        }
        else {
            socket.close(1000);
        }
    }
}
exports.MessageHandlerService = MessageHandlerService;
