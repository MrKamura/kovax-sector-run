"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CombatHandler = void 0;
const constants_1 = require("../../config/constants");
const utils_1 = require("../utils");
const constants_2 = require("../../config/constants");
const appearance_util_1 = require("../appearance.util");
/**
 * Combat-specific message handlers extracted from MessageHandlerService
 * Handles enemy_hit and player_hit message types
 */
class CombatHandler {
    constructor(services) {
        this.services = services;
    }
    startSpawnImmunityIfNeeded(entry, userId, services) {
        if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
            return;
        const now = Date.now();
        entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
        services.presence.setEntry(userId, entry);
        services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
    }
    /**
     * Handle enemy_hit message
     */
    async handleEnemyHit(user, message, services) {
        const enemyId = Number(message.enemyId);
        const requestedDamage = Math.max(0, Number(message.damage || 0));
        const presenceEntry = services.presence.getEntry(user.id);
        if (presenceEntry)
            this.startSpawnImmunityIfNeeded(presenceEntry, user.id, services);
        const level = presenceEntry?.level || 1;
        const maxDamage = (0, utils_1.playerStatsForLevel)(level, presenceEntry?.shipChoice).damage;
        const continuousLaser = Boolean(message.continuousLaser);
        const damageCap = continuousLaser ? maxDamage * 3 : maxDamage;
        let damage = Math.min(requestedDamage || 0, damageCap);
        const now = Date.now();
        if (presenceEntry?.furyExpiresAt && presenceEntry.furyExpiresAt > now) {
            damage = Math.round(damage * (presenceEntry.furyDamageMult ?? constants_2.FURY_DAMAGE_MULT));
        }
        const sector = presenceEntry ? services.sectorService.sectors.get(presenceEntry.sectorId) : null;
        if (!sector)
            return;
        const enemy = sector.world.enemies.get(enemyId);
        if (enemy && damage > 0) {
            enemy.health = Math.max(0, enemy.health - damage);
            if (enemy.health <= 0) {
                sector.world.enemies.delete(enemyId);
                const playerIsDead = presenceEntry?.isDead ?? false;
                if (playerIsDead) {
                    services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                }
                else {
                    const expGain = Math.max(1, Math.floor((25 + enemy.level * 10) / 5));
                    const tokenAmount = (0, utils_1.tokensForMobLevel)(enemy.level);
                    const tokenId = services.sectorService.spawnPickupPublic(sector, "tokens", enemy.x, enemy.y, tokenAmount);
                    services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                    setTimeout(() => {
                        if (sector.world.pickups.delete(tokenId)) {
                            services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                        }
                    }, constants_2.PICKUP_RESPAWN_MS);
                    try {
                        const progress = await services.player.awardPlayerExp(user.id, expGain, presenceEntry?.shipChoice, services.db);
                        if (progress) {
                            services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                            if (presenceEntry) {
                                presenceEntry.level = progress.level;
                                presenceEntry.maxHealth = progress.maxHealth;
                                if (typeof progress.health === "number")
                                    presenceEntry.health = progress.health;
                            }
                            if (progress.previousLevel != null && progress.level > progress.previousLevel) {
                                void (0, appearance_util_1.refreshPresenceAppearance)(services, user.id);
                                try {
                                    const nickname = presenceEntry?.nickname ?? "Игрок";
                                    const chatEntry = {
                                        id: `level-${Date.now()}-${user.id}`,
                                        userId: user.id,
                                        nickname: "Система",
                                        text: `${nickname} достиг уровня ${progress.level}.`,
                                        createdAt: Date.now(),
                                    };
                                    await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                                    services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                                }
                                catch {
                                    // ignore
                                }
                            }
                        }
                    }
                    catch (err) {
                        console.error("Failed to award exp:", err);
                    }
                    // Отслеживаем убийство моба для квеста и турнира
                    if (presenceEntry?.sectorId) {
                        try {
                            if (services.tournament)
                                void services.tournament.recordMobKill(user.id, enemy.level);
                            // Phase 3: refresh archetype from kill metrics (throttled)
                            if (presenceEntry) {
                                const n = (presenceEntry._mobKillAppearanceN ?? 0) + 1;
                                presenceEntry._mobKillAppearanceN = n;
                                if (n === 1 || n % 5 === 0) {
                                    void (0, appearance_util_1.refreshPresenceAppearance)(services, user.id);
                                }
                            }
                            const questProgress = await services.quest.incrementKills(user.id, presenceEntry.sectorId);
                            if (questProgress) {
                                // Добавляем название сектора
                                const sector = services.sectorService.sectors.get(presenceEntry.sectorId);
                                const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                                const questProgressWithName = { ...questProgress, sectorName };
                                // Отправляем обновление прогресса квеста
                                const sockets = services.presence.getSockets(user.id);
                                if (sockets) {
                                    const payload = JSON.stringify({
                                        type: "quest_progress",
                                        quest: questProgressWithName,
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
                                // Если квест выполнен успешно, выдаем награду
                                // Проверяем, что квест относится к текущему сектору игрока
                                if (questProgress.completedAt && questProgress.killsCompleted >= questProgress.killsRequired) {
                                    if (questProgress.sectorId !== presenceEntry.sectorId) {
                                        console.warn(`[MessageHandler] Quest sector mismatch: quest.sectorId=${questProgress.sectorId}, player.sectorId=${presenceEntry.sectorId}`);
                                        // Не выдаем награду за квест из другого сектора, продолжаем обработку
                                    }
                                    else {
                                        if (services.tournament)
                                            void services.tournament.recordQuestComplete(user.id);
                                        let reward = await services.quest.completeQuest(questProgress.id, user.id, presenceEntry.sectorId, presenceEntry.shipChoice);
                                        if (reward) {
                                            // Получаем обновленный квест с completedAt для отправки клиенту
                                            const completedQuest = await services.quest.getQuestById(questProgress.id);
                                            // Выдаем опыт
                                            if (reward.exp) {
                                                const progress = await services.player.awardPlayerExp(user.id, reward.exp, presenceEntry.shipChoice, services.db);
                                                if (progress) {
                                                    services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                                                    if (presenceEntry) {
                                                        presenceEntry.level = progress.level;
                                                        presenceEntry.maxHealth = progress.maxHealth;
                                                        if (typeof progress.health === "number")
                                                            presenceEntry.health = progress.health;
                                                    }
                                                }
                                            }
                                            // Обновляем ресурсы (токены уже выданы в completeQuest)
                                            const player = await services.db.getPlayerByUserId(user.id);
                                            if (player) {
                                                services.broadcast.sendPlayerUpdate(user.id, { resources: player.resources }, services.presence);
                                            }
                                            // Отправляем обновленный quest_progress с completedAt клиенту
                                            if (completedQuest) {
                                                // Добавляем название сектора
                                                const sector = services.sectorService.sectors.get(presenceEntry.sectorId || "");
                                                const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                                                const completedQuestWithName = { ...completedQuest, sectorName };
                                                const sockets = services.presence.getSockets(user.id);
                                                if (sockets) {
                                                    const payload = JSON.stringify({
                                                        type: "quest_progress",
                                                        quest: completedQuestWithName,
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
                                                    // Отправляем полное обновление сектора (questInfo + activeQuests), чтобы клиент показал квест перечёркнутым и убрал из активных
                                                    const allActiveQuestsAfter = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                                                    const mobQuestInfoAfter = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                                                    const pvpQuestInfoAfter = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                                                    const sectorPayload = JSON.stringify({
                                                        type: "quest_progress",
                                                        quest: null,
                                                        sectorId: presenceEntry.sectorId,
                                                        sectorName: sectorName ?? "",
                                                        available: mobQuestInfoAfter.available || pvpQuestInfoAfter.available,
                                                        completedAt: mobQuestInfoAfter.completedAt ?? pvpQuestInfoAfter.completedAt ?? null,
                                                        timeUntilReset: mobQuestInfoAfter.timeUntilReset ?? pvpQuestInfoAfter.timeUntilReset ?? null,
                                                        questInfo: {
                                                            mob_kills: mobQuestInfoAfter,
                                                            pvp_kills: pvpQuestInfoAfter,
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
                                            // Отправляем сообщение о завершении квеста
                                            if (reward) {
                                                try {
                                                    const nickname = presenceEntry?.nickname ?? "Игрок";
                                                    // Получаем название сектора
                                                    const sector = services.sectorService.sectors.get(presenceEntry.sectorId || "");
                                                    const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                                                    const chatEntry = {
                                                        id: `quest-${Date.now()}-${user.id}`,
                                                        userId: user.id,
                                                        nickname: "Система",
                                                        text: `${nickname} выполнил ежедневный квест в ${sectorName}! Награда: +${reward.exp} опыта, +${reward.tokens} токенов.`,
                                                        createdAt: Date.now(),
                                                    };
                                                    await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                                                    services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                                                }
                                                catch {
                                                    // ignore
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            else {
                                // Квест истёк по времени или был удалён - отправляем обновление клиенту
                                const sector = services.sectorService.sectors.get(presenceEntry.sectorId);
                                const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                                const allActiveQuests = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                                const mobQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                                const pvpQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                                const sockets = services.presence.getSockets(user.id);
                                if (sockets) {
                                    // Отправляем активные квесты (если есть)
                                    if (allActiveQuests.length > 0) {
                                        for (const activeQuest of allActiveQuests) {
                                            const questWithName = { ...activeQuest, sectorName };
                                            const payload = JSON.stringify({
                                                type: "quest_progress",
                                                quest: questWithName,
                                                sectorId: presenceEntry.sectorId,
                                                sectorName: sectorName,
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
                                    // Отправляем информацию о секторе
                                    const payload = JSON.stringify({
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
                                        activeQuests: allActiveQuests.map((q) => ({ ...q, sectorName })),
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
                            console.error("Failed to update quest progress:", err);
                        }
                    }
                }
                setTimeout(() => {
                    services.sectorService.spawnEnemyPublic(sector);
                    services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                }, constants_2.ENEMY_RESPAWN_MS);
            }
            else {
                services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
            }
        }
    }
    /**
     * Handle player_hit message
     */
    async handlePlayerHit(user, message, services) {
        const targetUserId = Number(message.targetUserId);
        if (!Number.isFinite(targetUserId) || targetUserId <= 0)
            return;
        const attacker = services.presence.getEntry(user.id);
        const victim = services.presence.getEntry(targetUserId);
        if (!attacker || !victim)
            return;
        if (attacker.isDead || victim.isDead)
            return;
        if (!attacker.sectorId || attacker.sectorId !== victim.sectorId)
            return;
        const sector = services.sectorService.sectors.get(attacker.sectorId);
        if (sector?.world.safeZone) {
            if (services.sectorService.isInsideSafeZone(sector.world.safeZone, attacker.x, attacker.y) ||
                services.sectorService.isInsideSafeZone(sector.world.safeZone, victim.x, victim.y))
                return;
        }
        const now = Date.now();
        if (victim.invulnerableUntil && victim.invulnerableUntil > now)
            return;
        const requestedDamage = Math.max(0, Number(message.damage || 0));
        const maxDamage = (0, utils_1.playerStatsForLevel)(attacker.level || 1, attacker.shipChoice).damage;
        const continuousLaser = Boolean(message.continuousLaser);
        const damageCap = continuousLaser ? maxDamage * 3 : maxDamage;
        let damage = Math.min(requestedDamage || 0, damageCap);
        if (attacker.furyExpiresAt && attacker.furyExpiresAt > now) {
            damage = Math.round(damage * (attacker.furyDamageMult ?? constants_2.FURY_DAMAGE_MULT));
        }
        if (attacker.vengeanceTargetUserId === targetUserId && attacker.vengeanceExpiresAt && attacker.vengeanceExpiresAt > now) {
            damage = Math.round(damage * constants_2.VENGEANCE_DAMAGE_MULT);
        }
        if (!damage)
            return;
        const victimRow = await services.db.getPlayerByUserId(targetUserId);
        if (!victimRow)
            return;
        const storedHealth = Number(victimRow.health);
        const currentHealth = Number.isFinite(storedHealth) ? storedHealth : Number(victim.health || 0);
        const victimInFury = victim.furyExpiresAt && victim.furyExpiresAt > now;
        const minHealth = victimInFury ? 1 : 0;
        const nextHealth = Math.max(minHealth, currentHealth - damage);
        let resources = victimRow.resources || { scrap: 0, tokens: 0 };
        const tokens = Number(resources.tokens ?? 0) || 0;
        let exp = Number(victimRow.exp ?? 0) || 0;
        const progress = victimRow.monsterProgress || {};
        const victimMonsterKey = (0, utils_1.normalizeMonsterChoice)(victim.shipChoice);
        const storedProgress = (0, utils_1.getMonsterProgressEntry)(progress, victimMonsterKey) || {};
        const nextProgress = {
            ...progress,
            [victimMonsterKey]: { ...storedProgress, exp, health: nextHealth },
        };
        let death = null;
        const diedNow = currentHealth > 0 && nextHealth === 0;
        if (diedNow) {
            const sectorGrade = sector?.grade ?? 1;
            const basePercent = (0, utils_1.randInt)(constants_2.DEATH_PENALTY_BASE_PERCENT_MIN, constants_2.DEATH_PENALTY_BASE_PERCENT_MAX);
            const sectorPercent = constants_2.PVP_DEATH_PENALTY_PERCENT_BY_GRADE[sectorGrade] ?? constants_2.PVP_DEATH_PENALTY_PERCENT_BY_GRADE[1];
            const penaltyPercent = Math.min(100, Math.floor((basePercent + sectorPercent) * constants_2.PVP_DEATH_PENALTY_EXTRA_MULT));
            const percent = Math.max(0, Math.min(100, penaltyPercent)) / 100;
            let lostTokens = Math.floor(tokens * percent);
            let lostExp = Math.floor(exp * percent);
            if (tokens > 0 && lostTokens === 0)
                lostTokens = 1;
            if (exp > 0 && lostExp === 0)
                lostExp = 1;
            resources = { ...resources, tokens: Math.max(0, tokens - lostTokens) };
            exp = Math.max(0, exp - lostExp);
            death = {
                lostTokens,
                lostExp,
                expPercent: penaltyPercent,
                tokenPercent: penaltyPercent,
                killedBy: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
                killedByUserId: user.id,
            };
            services.broadcast.broadcastToSector(attacker.sectorId, {
                type: "sector_kill_flash",
                killerName: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
                victimName: victim.nickname ?? `Пилот ${targetUserId}`,
            }, services.presence);
            try {
                const chatEntry = {
                    id: `${Date.now()}-pvp-${user.id}-${targetUserId}`,
                    userId: user.id,
                    nickname: "Система",
                    text: `${death.killedBy} убил ${victim.nickname ?? `Пилот ${targetUserId}`}.`,
                    createdAt: Date.now(),
                };
                await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
            }
            catch {
                // ignore
            }
            // Турнир: PvP убийство и месть
            if (services.tournament) {
                void services.tournament.recordPvpKill(user.id, victim?.level ?? 1).then(() => (0, appearance_util_1.refreshPresenceAppearance)(services, user.id));
                if (attacker.vengeanceTargetUserId === targetUserId && attacker.vengeanceExpiresAt && attacker.vengeanceExpiresAt > now) {
                    void services.tournament.recordRevengeKill(user.id);
                }
                if (death)
                    void services.tournament.recordDeath(targetUserId, true);
            }
            // Отслеживаем убийство игрока для PvP квеста убийцы
            if (attacker?.sectorId) {
                try {
                    const pvpQuestProgress = await services.quest.incrementPvpKills(user.id, attacker.sectorId);
                    if (pvpQuestProgress) {
                        // Добавляем название сектора
                        const sector = services.sectorService.sectors.get(attacker.sectorId);
                        const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                        const pvpQuestProgressWithName = { ...pvpQuestProgress, sectorName };
                        // Отправляем обновление прогресса PvP квеста
                        const sockets = services.presence.getSockets(user.id);
                        if (sockets) {
                            const payload = JSON.stringify({
                                type: "quest_progress",
                                quest: pvpQuestProgressWithName,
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
                        // Если PvP квест выполнен, выдаем награду и убираем флаг hasPvpQuest
                        if (pvpQuestProgress.completedAt && pvpQuestProgress.killsCompleted >= pvpQuestProgress.killsRequired) {
                            // Убираем флаг hasPvpQuest при завершении квеста
                            if (attacker.hasPvpQuest) {
                                attacker.hasPvpQuest = false;
                                services.presence.setEntry(user.id, attacker);
                                services.broadcast.broadcastPresence(attacker.sectorId, services.presence);
                            }
                            const reward = await services.quest.completeQuest(pvpQuestProgress.id, user.id, attacker.sectorId, attacker.shipChoice);
                            if (reward) {
                                // Выдаем опыт
                                if (reward.exp) {
                                    const progress = await services.player.awardPlayerExp(user.id, reward.exp, attacker.shipChoice, services.db);
                                    if (progress) {
                                        services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                                    }
                                }
                                // Обновляем ресурсы
                                const player = await services.db.getPlayerByUserId(user.id);
                                if (player) {
                                    services.broadcast.sendPlayerUpdate(user.id, { resources: player.resources }, services.presence);
                                }
                                // Отправляем сообщение о завершении PvP квеста
                                try {
                                    const nickname = attacker?.nickname ?? "Игрок";
                                    const sector = services.sectorService.sectors.get(attacker.sectorId || "");
                                    const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                                    const chatEntry = {
                                        id: `quest-pvp-${Date.now()}-${user.id}`,
                                        userId: user.id,
                                        nickname: "Система",
                                        text: `${nickname} выполнил PvP квест в ${sectorName}! Награда: +${reward.exp} опыта, +${reward.tokens} токенов.`,
                                        createdAt: Date.now(),
                                    };
                                    await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                                    services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                                }
                                catch {
                                    // ignore
                                }
                            }
                        }
                    }
                }
                catch (err) {
                    console.error("Failed to update PvP quest progress:", err);
                }
            }
            // Проваливаем PvP квест убитого игрока (если он был в PvP квесте)
            if (victim?.sectorId) {
                try {
                    await services.quest.failPvpQuest(targetUserId, victim.sectorId);
                    // Убираем флаг hasPvpQuest при провале квеста
                    if (victim.hasPvpQuest) {
                        victim.hasPvpQuest = false;
                        services.presence.setEntry(targetUserId, victim);
                        services.broadcast.broadcastPresence(victim.sectorId, services.presence);
                    }
                    // Отправляем сообщение о провале квеста
                    const sector = services.sectorService.sectors.get(victim.sectorId);
                    const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                    const chatEntry = {
                        id: `quest-pvp-failed-${Date.now()}-${targetUserId}`,
                        userId: targetUserId,
                        nickname: "Система",
                        text: `${victim.nickname ?? `Пилот ${targetUserId}`}, PvP квест провален в ${sectorName}. Попробуйте еще раз!`,
                        createdAt: Date.now(),
                    };
                    await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                    services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                }
                catch (err) {
                    console.error("Failed to fail PvP quest:", err);
                }
            }
            try {
                if (lostTokens > 0) {
                    const killerRow = await services.db.getPlayerByUserId(user.id);
                    const rawKiller = killerRow?.resources;
                    const killerResources = {
                        scrap: Number(rawKiller?.scrap ?? 0) || 0,
                        tokens: (Number(rawKiller?.tokens ?? 0) || 0) + lostTokens,
                    };
                    await services.db.updatePlayer(user.id, { resources: killerResources });
                    services.broadcast.sendPlayerUpdate(user.id, { resources: killerResources }, services.presence);
                }
                if (lostExp > 0) {
                    const progress = await services.player.awardPlayerExp(user.id, lostExp, attacker.shipChoice, services.db);
                    if (progress) {
                        services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                        attacker.level = progress.level;
                        attacker.maxHealth = progress.maxHealth;
                        if (typeof progress.health === "number")
                            attacker.health = progress.health;
                        services.presence.setEntry(user.id, attacker);
                        if (progress.previousLevel != null && progress.level > progress.previousLevel) {
                            void (0, appearance_util_1.refreshPresenceAppearance)(services, user.id);
                            try {
                                const chatEntry = {
                                    id: `level-${Date.now()}-${user.id}-pvp`,
                                    userId: user.id,
                                    nickname: "Система",
                                    text: `${attacker.nickname ?? "Игрок"} достиг уровня ${progress.level}.`,
                                    createdAt: Date.now(),
                                };
                                await services.chat.persistChatMessage(chatEntry, "global", "", services.db);
                                services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                            }
                            catch {
                                // ignore
                            }
                        }
                    }
                }
            }
            catch (err) {
                console.error("Failed to award PvP rewards:", err);
            }
            victim.isDead = true;
        }
        try {
            const updateResources = {
                scrap: Number(resources.scrap ?? 0) || 0,
                tokens: Number(resources.tokens ?? 0) || 0,
            };
            await services.db.updatePlayer(targetUserId, {
                health: nextHealth,
                lastHealthAt: new Date(),
                exp,
                resources: updateResources,
                monsterProgress: nextProgress,
            });
        }
        catch (err) {
            console.error("Failed to persist PvP damage:", err);
        }
        victim.health = nextHealth;
        victim.updatedAt = Date.now();
        if (death) {
            if (attacker.vengeanceTargetUserId === targetUserId) {
                attacker.vengeanceTargetUserId = undefined;
                attacker.vengeanceExpiresAt = undefined;
                attacker.updatedAt = Date.now();
                services.presence.setEntry(user.id, attacker);
                services.broadcast.sendSelfUpdate(user.id, { vengeance: null }, services.presence);
            }
            if (victim.huntedByUserId === user.id) {
                victim.huntedByUserId = undefined;
                victim.huntedExpiresAt = undefined;
                services.broadcast.sendSelfUpdate(targetUserId, { hunted: null }, services.presence);
            }
            else {
                victim.huntedByUserId = user.id;
                victim.huntedExpiresAt = Date.now() + constants_2.VENGEANCE_DURATION_MS;
            }
        }
        services.presence.setEntry(targetUserId, victim);
        services.broadcast.broadcastPresence(attacker.sectorId, services.presence);
        services.broadcast.sendPlayerUpdate(targetUserId, { health: nextHealth, exp, resources }, services.presence);
        services.broadcast.broadcastToSector(attacker.sectorId, {
            type: "player_shot_result",
            attackerUserId: user.id,
            victimUserId: targetUserId,
            attackerX: attacker.x,
            attackerY: attacker.y,
        }, services.presence);
        if (death) {
            services.broadcast.sendDeathUpdate(targetUserId, death, services.presence);
            if (victim.huntedByUserId != null && victim.huntedExpiresAt != null) {
                const huntedPayload = {
                    hunted: {
                        hunterUserId: victim.huntedByUserId,
                        hunterNickname: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
                        expiresAt: victim.huntedExpiresAt,
                    },
                };
                services.broadcast.sendSelfUpdate(targetUserId, huntedPayload, services.presence);
            }
        }
    }
}
exports.CombatHandler = CombatHandler;
