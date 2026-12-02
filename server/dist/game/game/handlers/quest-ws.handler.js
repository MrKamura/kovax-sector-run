"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuestWsHandler = void 0;
class QuestWsHandler {
    constructor(services) {
        this.services = services;
    }
    async handleStartQuest(user, message) {
        const presenceEntry = this.services.presence.getEntry(user.id);
        if (!presenceEntry?.sectorId)
            return;
        try {
            // Получаем тип квеста из сообщения (по умолчанию mob_kills)
            const questType = message.questType || "mob_kills";
            // Получаем информацию о секторе
            const sector = this.services.sectorService.sectors.get(presenceEntry.sectorId);
            const sectorName = sector ? this.services.sectorService.getSectorDisplayName(sector) : undefined;
            // Проверяем, разрешены ли PvP квесты в этом секторе (белые сектора не имеют PvP квестов)
            if (questType === "pvp_kills") {
                const pvpAllowed = sector?.config?.pvpAllowed ?? false;
                if (!pvpAllowed) {
                    // Белый сектор - PvP квесты недоступны
                    const sockets = this.services.presence.getSockets(user.id);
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
            const allActiveQuests = await this.services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
            const activeQuestOfType = allActiveQuests.find(q => q.questType === questType);
            if (activeQuestOfType) {
                // Добавляем название сектора
                const questWithName = { ...activeQuestOfType, sectorName };
                // Отправляем существующий квест
                const sockets = this.services.presence.getSockets(user.id);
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
                    const mobQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                    const pvpQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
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
                    this.services.presence.setEntry(user.id, presenceEntry);
                    this.services.broadcast.broadcastPresence(presenceEntry.sectorId, this.services.presence);
                }
                return;
            }
            // Создаем новый квест указанного типа
            const questProgress = await this.services.quest.createQuest(user.id, presenceEntry.sectorId, questType);
            if (questProgress) {
                // Добавляем название сектора
                const questWithName = { ...questProgress, sectorName };
                const sockets = this.services.presence.getSockets(user.id);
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
                    const allActiveQuestsAfter = await this.services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                    const mobQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                    const pvpQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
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
                const sockets = this.services.presence.getSockets(user.id);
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
    async handleCancelQuest(user, message) {
        const presenceEntry = this.services.presence.getEntry(user.id);
        if (!presenceEntry?.sectorId)
            return;
        try {
            // Получаем тип квеста из сообщения (если не указан, отменяем все - для совместимости)
            const questType = message.questType;
            // Проверяем, есть ли активный квест перед отменой
            const allActiveQuests = await this.services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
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
            const directQuestCheck = await this.services.db.getDailyQuests(whereClause);
            // Если getAllActiveQuests не нашёл квест, но он есть в БД, возможно он истёк
            if (directQuestCheck.length > 0 && allActiveQuests.length === 0) {
                for (const q of directQuestCheck) {
                    const expiresAt = new Date(q.expiresAt).getTime();
                    const now = Date.now();
                }
            }
            await this.services.quest.cancelQuest(user.id, presenceEntry.sectorId, questType);
            // Убираем флаг hasPvpQuest если был активный PvP квест и он был отменен
            if (questType === "pvp_kills" && hasPvpQuest && presenceEntry.hasPvpQuest) {
                presenceEntry.hasPvpQuest = false;
                this.services.presence.setEntry(user.id, presenceEntry);
                this.services.broadcast.broadcastPresence(presenceEntry.sectorId, this.services.presence);
            }
            // Всегда отправляем обновление клиенту, даже если не было найдено активных квестов для отмены
            // (например, квест уже был отменен ранее, но клиент все еще показывает его как активный)
            const allActiveQuestsAfterCancel = await this.services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
            const sectorName = this.services.sectorService.getSectorDisplayName(this.services.sectorService.sectors.get(presenceEntry.sectorId));
            const sockets = this.services.presence.getSockets(user.id);
            if (sockets) {
                const mobQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                const pvpQuestInfo = await this.services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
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
}
exports.QuestWsHandler = QuestWsHandler;
