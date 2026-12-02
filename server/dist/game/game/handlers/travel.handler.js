"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TravelHandler = void 0;
const constants_1 = require("../../config/constants");
const utils_1 = require("../utils");
/**
 * Travel-specific message handlers extracted from MessageHandlerService
 * Handles use_black_hole and travel_lower_grade message types
 */
class TravelHandler {
    constructor(services) {
        this.services = services;
    }
    /**
     * Handle black hole travel
     */
    async handleUseBlackHole(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        (0, utils_1.startSpawnImmunityIfNeeded)(entry, user.id, services);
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
        const requiredLevel = constants_1.MIN_PLAYER_LEVEL_FOR_SECTOR_LEVEL[targetLevel] ?? 1;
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
    /**
     * Free UI travel: same sector level, strictly lower grade (color) — no black hole required.
     */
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
}
exports.TravelHandler = TravelHandler;
