"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuestService = void 0;
class QuestService {
    constructor(db, player) {
        this.db = db;
        this.player = player;
    }
    /** Map raw snake_case daily_quests row → camelCase. */
    mapRawQuest(row) {
        return {
            id: row.id,
            userId: row.user_id,
            sectorId: row.sector_id,
            questType: row.quest_type,
            killsRequired: row.kills_required,
            killsCompleted: row.kills_completed,
            timeLimitMinutes: row.time_limit_minutes,
            startedAt: row.started_at,
            expiresAt: row.expires_at,
            completedAt: row.completed_at ?? null,
            failedAt: row.failed_at ?? null,
            rewardExp: row.reward_exp,
            rewardTokens: row.reward_tokens,
        };
    }
    toMs(value) {
        if (value == null)
            return null;
        if (typeof value === "number")
            return value;
        return new Date(value).getTime();
    }
    /** Начало текущего дня по Москве (UTC+3) в UTC и начало следующего дня (для сброса квестов). */
    getMoscowDayBounds() {
        const now = new Date();
        const moscowOffsetMin = 180; // Москва = UTC+3
        const mskDate = new Date(now.getTime() + moscowOffsetMin * 60000);
        const y = mskDate.getUTCFullYear();
        const m = mskDate.getUTCMonth();
        const d = mskDate.getUTCDate();
        const todayStartUTC = new Date(Date.UTC(y, m, d) - 3 * 60 * 60 * 1000);
        const tomorrowStart = new Date(todayStartUTC.getTime() + 24 * 60 * 60 * 1000);
        return { todayStartUTC, tomorrowStart };
    }
    /**
     * Создать новый квест для пользователя в секторе
     * @param questType Тип квеста: "mob_kills" или "pvp_kills"
     */
    async createQuest(userId, sectorId, questType = "mob_kills") {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in createQuest");
                return null;
            }
            const { todayStartUTC } = this.getMoscowDayBounds();
            const now = new Date();
            // Check if quest was completed today
            const existingResult = await this.db.pool.query(`SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND quest_type = $3 AND started_at >= $4
         ORDER BY started_at DESC
         LIMIT 1`, [userId, sectorId, questType, todayStartUTC]);
            const existingToday = existingResult.rows[0]
                ? this.mapRawQuest(existingResult.rows[0])
                : null;
            // If this quest type was successfully completed today, do not allow creating again until next day
            const completedAtMs = this.toMs(existingToday?.completedAt);
            if (existingToday && completedAtMs != null && completedAtMs >= todayStartUTC.getTime()) {
                return null; // Квест уже успешно выполнен сегодня
            }
            // Check for active quest
            if (existingToday && !existingToday.completedAt) {
                const expiresAt = this.toMs(existingToday.expiresAt);
                const nowMs = Date.now();
                // Проверяем, не истёк ли квест
                if (nowMs >= expiresAt) {
                    // Expired quest - delete and create new
                    await this.db.deleteDailyQuests({ id: existingToday.id });
                    // Continue with new quest creation
                }
                else {
                    const timeRemaining = Math.max(0, expiresAt - nowMs);
                    return {
                        id: existingToday.id,
                        sectorId: existingToday.sectorId,
                        questType: existingToday.questType,
                        killsRequired: existingToday.killsRequired,
                        killsCompleted: existingToday.killsCompleted,
                        timeLimitMinutes: existingToday.timeLimitMinutes,
                        startedAt: this.toMs(existingToday.startedAt),
                        expiresAt,
                        completedAt: null,
                        failedAt: null,
                        rewardExp: existingToday.rewardExp,
                        rewardTokens: existingToday.rewardTokens,
                        timeRemaining,
                    };
                }
            }
            // Set quest parameters by type
            let killsRequired;
            let timeLimitMinutes;
            let rewardExp;
            let rewardTokens;
            if (questType === "pvp_kills") {
                killsRequired = 3; // PvP kills required
                timeLimitMinutes = 10; // Time limit minutes
                rewardExp = 500;
                rewardTokens = 150;
            }
            else {
                // mob_kills
                killsRequired = 20;
                timeLimitMinutes = 5;
                rewardExp = 250;
                rewardTokens = 75;
            }
            const expiresAt = new Date(now.getTime() + timeLimitMinutes * 60 * 1000);
            const quest = await this.db.createDailyQuest({
                userId,
                sectorId,
                questType,
                killsRequired,
                killsCompleted: 0,
                timeLimitMinutes,
                startedAt: now,
                expiresAt,
                completedAt: null,
                failedAt: null,
                rewardExp,
                rewardTokens,
            });
            return {
                id: quest.id,
                sectorId: quest.sectorId,
                questType: quest.questType,
                killsRequired: quest.killsRequired,
                killsCompleted: quest.killsCompleted,
                timeLimitMinutes: quest.timeLimitMinutes,
                startedAt: this.toMs(quest.startedAt),
                expiresAt: expiresAt.getTime(),
                completedAt: null,
                failedAt: quest.failedAt ? this.toMs(quest.failedAt) : null,
                rewardExp: quest.rewardExp,
                rewardTokens: quest.rewardTokens,
                timeRemaining: timeLimitMinutes * 60 * 1000,
            };
        }
        catch (err) {
            console.error("Failed to create quest:", err);
            return null;
        }
    }
    /**
     * Получить или создать активный квест для пользователя в секторе
     * Для тестов: создает новый квест каждый раз (бесконечное выполнение)
     * @deprecated Используйте createQuest для явного создания квеста
     */
    async getOrCreateQuest(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in getOrCreateQuest");
                return null;
            }
            const now = new Date();
            // Test mode: always create new quest
            // Uncomment for production to check existing quests
            /*
            const existing = await this.db.getDailyQuests({
              userId,
              sectorId,
              completedAt: null,
            });
            */
            // Create new quest
            const timeLimitMinutes = 5;
            const expiresAt = new Date(now.getTime() + timeLimitMinutes * 60 * 1000);
            const quest = await this.db.createDailyQuest({
                userId,
                sectorId,
                questType: "mob_kills",
                killsRequired: 20,
                killsCompleted: 0,
                timeLimitMinutes,
                startedAt: now,
                expiresAt,
                completedAt: null,
                failedAt: null,
                rewardExp: 250,
                rewardTokens: 75,
            });
            return {
                id: quest.id,
                sectorId: quest.sectorId,
                questType: quest.questType,
                killsRequired: quest.killsRequired,
                killsCompleted: quest.killsCompleted,
                timeLimitMinutes: quest.timeLimitMinutes,
                startedAt: this.toMs(quest.startedAt),
                expiresAt: expiresAt.getTime(),
                completedAt: null,
                failedAt: quest.failedAt ? this.toMs(quest.failedAt) : null,
                rewardExp: quest.rewardExp,
                rewardTokens: quest.rewardTokens,
                timeRemaining: timeLimitMinutes * 60 * 1000,
            };
        }
        catch (err) {
            console.error("Failed to get or create quest:", err);
            return null;
        }
    }
    /**
     * Увеличить счетчик убийств для квеста
     */
    async incrementKills(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in incrementKills");
                return null;
            }
            const quests = await this.db.getDailyQuests({
                userId,
                sectorId,
                questType: "mob_kills",
                completedAt: null, // Только активные (не завершённые) квесты
            });
            if (quests.length === 0)
                return null;
            quests.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
            const quest = quests[0];
            const now = Date.now();
            const expiresAt = this.toMs(quest.expiresAt);
            // Проверяем, не истекло ли время
            if (now >= expiresAt) {
                // Время истекло — удаляем запись квеста, чтобы игрок мог взять его снова
                await this.db.deleteDailyQuests({ id: quest.id });
                // Возвращаем null, чтобы message-handler знал что квест истёк и был удалён
                return null;
            }
            const newKillsCompleted = quest.killsCompleted + 1;
            await this.db.updateDailyQuest(quest.id, { killsCompleted: newKillsCompleted });
            // Проверяем, выполнено ли задание (completeQuest будет вызван из message-handler)
            const isCompleted = newKillsCompleted >= quest.killsRequired;
            const timeRemaining = Math.max(0, expiresAt - now);
            return {
                id: quest.id,
                sectorId: quest.sectorId,
                questType: quest.questType,
                killsRequired: quest.killsRequired,
                killsCompleted: newKillsCompleted,
                timeLimitMinutes: quest.timeLimitMinutes,
                startedAt: this.toMs(quest.startedAt),
                expiresAt,
                completedAt: isCompleted ? now : null, // Помечаем как выполненный с текущим временем, если достигнут лимит
                failedAt: null,
                rewardExp: quest.rewardExp,
                rewardTokens: quest.rewardTokens,
                timeRemaining: isCompleted ? 0 : timeRemaining,
            };
        }
        catch (err) {
            console.error("Failed to increment kills:", err);
            return null;
        }
    }
    /**
     * Получить квест по ID
     */
    async getQuestById(questId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in getQuestById");
                return null;
            }
            const quest = await this.db.getDailyQuestById(questId);
            if (!quest)
                return null;
            const expiresAt = this.toMs(quest.expiresAt);
            const completedAt = this.toMs(quest.completedAt);
            const now = Date.now();
            const timeRemaining = completedAt ? 0 : Math.max(0, expiresAt - now);
            return {
                id: quest.id,
                sectorId: quest.sectorId,
                questType: quest.questType,
                killsRequired: quest.killsRequired,
                killsCompleted: quest.killsCompleted,
                timeLimitMinutes: quest.timeLimitMinutes,
                startedAt: this.toMs(quest.startedAt),
                expiresAt,
                completedAt,
                failedAt: this.toMs(quest.failedAt),
                rewardExp: quest.rewardExp,
                rewardTokens: quest.rewardTokens,
                timeRemaining,
            };
        }
        catch (err) {
            console.error("Failed to get quest by id:", err);
            return null;
        }
    }
    /**
     * Завершить квест и выдать награду
     */
    async completeQuest(questId, userId, sectorId, _shipChoice) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in completeQuest");
                return null;
            }
            const quest = await this.db.getDailyQuestById(questId);
            if (!quest || quest.completedAt) {
                return null;
            }
            // Проверяем, что квест принадлежит правильному пользователю и сектору
            if (quest.userId !== userId) {
                console.error(`[QuestService] completeQuest: userId mismatch: quest.userId=${quest.userId}, userId=${userId}`);
                return null;
            }
            if (quest.sectorId !== sectorId) {
                console.error(`[QuestService] completeQuest: sectorId mismatch: quest.sectorId=${quest.sectorId}, sectorId=${sectorId}`);
                return null;
            }
            const now = new Date();
            await this.db.updateDailyQuest(quest.id, { completedAt: now });
            // Record completion per sector in user database (for stats/history)
            try {
                await this.db.createUserQuestCompletion({
                    userId: quest.userId,
                    sectorId: quest.sectorId,
                    questType: quest.questType,
                    completedAt: now,
                    rewardExp: quest.rewardExp,
                    rewardTokens: quest.rewardTokens,
                    dailyQuestId: quest.id,
                });
            }
            catch (err) {
                console.error("[QuestService] Failed to record user_quest_completion:", err);
            }
            // Выдаем токены
            const player = await this.db.getPlayerByUserId(userId);
            if (player) {
                const resources = player.resources || { scrap: 0, tokens: 0 };
                const nextResources = {
                    scrap: Number(resources.scrap ?? 0) || 0,
                    tokens: (Number(resources.tokens ?? 0) || 0) + quest.rewardTokens,
                };
                await this.db.updatePlayer(userId, { resources: nextResources });
            }
            return {
                exp: quest.rewardExp,
                tokens: quest.rewardTokens,
            };
        }
        catch (err) {
            console.error("Failed to complete quest:", err);
            return null;
        }
    }
    /**
     * Получить информацию о квесте в секторе (статус, время до обновления и т.д.)
     * @param questType Если указан, возвращает информацию только для этого типа квеста. Если не указан, возвращает общую информацию.
     */
    async getQuestInfo(userId, sectorId, questType) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in getQuestInfo");
                return { available: false, completedAt: null, timeUntilReset: null };
            }
            const { todayStartUTC, tomorrowStart } = this.getMoscowDayBounds();
            const now = new Date();
            // Проверяем квесты для этого сектора сегодня (только указанного типа, если указан)
            let existingResult;
            if (questType) {
                existingResult = await this.db.pool.query(`SELECT * FROM daily_quests
           WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3 AND quest_type = $4
           ORDER BY started_at DESC`, [userId, sectorId, todayStartUTC, questType]);
            }
            else {
                existingResult = await this.db.pool.query(`SELECT * FROM daily_quests
           WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3
           ORDER BY started_at DESC`, [userId, sectorId, todayStartUTC]);
            }
            const existingToday = existingResult.rows.map((row) => this.mapRawQuest(row));
            const timeUntilReset = Math.max(0, tomorrowStart.getTime() - now.getTime());
            // available = можно взять новый квест (не «уже активен»).
            const ofType = (type) => existingToday.filter((q) => q.questType === type);
            const isActive = (type) => ofType(type).some((q) => !q.completedAt);
            const completedOf = (type) => ofType(type).find((q) => q.completedAt);
            if (questType) {
                if (isActive(questType)) {
                    return { available: false, completedAt: null, timeUntilReset: null };
                }
                const done = completedOf(questType);
                if (done) {
                    return {
                        available: false,
                        completedAt: this.toMs(done.completedAt),
                        timeUntilReset,
                    };
                }
                return { available: true, completedAt: null, timeUntilReset: null };
            }
            const canStartMob = !isActive("mob_kills") && !completedOf("mob_kills");
            const canStartPvp = !isActive("pvp_kills") && !completedOf("pvp_kills");
            if (canStartMob || canStartPvp) {
                return { available: true, completedAt: null, timeUntilReset: null };
            }
            const lastCompleted = existingToday.find((q) => q.completedAt) ?? null;
            return {
                available: false,
                completedAt: lastCompleted ? this.toMs(lastCompleted.completedAt) : null,
                timeUntilReset: lastCompleted ? timeUntilReset : null,
            };
        }
        catch (err) {
            console.error("Failed to get quest info:", err);
            return { available: false, completedAt: null, timeUntilReset: null };
        }
    }
    /**
     * Проверить, доступен ли квест для пользователя в секторе
     * Возвращает true, если можно создать новый квест (не выполнен сегодня)
     */
    async isQuestAvailable(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in isQuestAvailable");
                return false;
            }
            const { todayStartUTC } = this.getMoscowDayBounds();
            // Проверяем все квесты для этого сектора
            const existingResult = await this.db.pool.query(`SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3
         ORDER BY started_at DESC`, [userId, sectorId, todayStartUTC]);
            const existingToday = existingResult.rows.map((row) => this.mapRawQuest(row));
            // true only if at least one quest type can still be started (not active, not completed today)
            const mobActive = existingToday.some((q) => q.questType === "mob_kills" && !q.completedAt);
            const pvpActive = existingToday.some((q) => q.questType === "pvp_kills" && !q.completedAt);
            const mobCompleted = existingToday.some((q) => q.questType === "mob_kills" && q.completedAt);
            const pvpCompleted = existingToday.some((q) => q.questType === "pvp_kills" && q.completedAt);
            const canStartMob = !mobActive && !mobCompleted;
            const canStartPvp = !pvpActive && !pvpCompleted;
            return canStartMob || canStartPvp;
        }
        catch (err) {
            console.error("Failed to check quest availability:", err);
            return false;
        }
    }
    /**
     * Получить активный квест для пользователя в секторе
     */
    async getActiveQuest(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined");
                return null;
            }
            // Получаем все активные квесты для пользователя в секторе (только не завершённые)
            const quests = await this.db.getDailyQuests({
                userId,
                sectorId,
                completedAt: null, // Только активные (не завершённые) квесты
            });
            if (quests.length === 0)
                return null;
            const now = Date.now();
            const activeQuests = [];
            for (const quest of quests) {
                const expiresAt = this.toMs(quest.expiresAt);
                // Проверяем, не истекло ли время
                if (now >= expiresAt) {
                    // Время истекло — удаляем запись квеста
                    await this.db.deleteDailyQuests({ id: quest.id });
                    continue;
                }
                const timeRemaining = Math.max(0, expiresAt - now);
                activeQuests.push({
                    id: quest.id,
                    sectorId: quest.sectorId,
                    questType: quest.questType,
                    killsRequired: quest.killsRequired,
                    killsCompleted: quest.killsCompleted,
                    timeLimitMinutes: quest.timeLimitMinutes,
                    startedAt: this.toMs(quest.startedAt),
                    expiresAt,
                    completedAt: null,
                    failedAt: null,
                    rewardExp: quest.rewardExp,
                    rewardTokens: quest.rewardTokens,
                    timeRemaining,
                });
            }
            // Возвращаем первый активный квест (для обратной совместимости)
            // В будущем можно вернуть массив всех активных квестов
            return activeQuests.length > 0 ? activeQuests[0] : null;
        }
        catch (err) {
            console.error("Failed to get active quest:", err);
            return null;
        }
    }
    /**
     * Отменить активный квест для пользователя в секторе
     * Удаляет запись квеста, чтобы пользователь мог взять его снова
     * @param questType Если указан, отменяет только квест этого типа. Если не указан, отменяет все активные квесты (для совместимости при переходе в другой сектор)
     */
    async cancelQuest(userId, sectorId, questType) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in cancelQuest");
                return false;
            }
            // Удаляем активные квесты в секторе (только указанного типа, если указан)
            // Удаляем только активные (не завершённые) квесты, чтобы пользователь мог взять их снова
            const whereClause = {
                userId,
                sectorId,
                completedAt: null, // Только активные квесты (не завершённые)
            };
            if (questType) {
                whereClause.questType = questType;
            }
            const quests = await this.db.getDailyQuests(whereClause);
            if (quests.length === 0) {
                return false;
            }
            // Удаляем запись квеста вместо пометки failedAt - так пользователь может взять квест снова
            await this.db.deleteDailyQuests({ id: quests.map(q => q.id) });
            return true;
        }
        catch (err) {
            console.error("Failed to cancel quest:", err);
            return false;
        }
    }
    /**
     * Получить все активные квесты для пользователя в секторе
     */
    async getAllActiveQuests(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in getAllActiveQuests");
                return [];
            }
            const quests = await this.db.getDailyQuests({
                userId,
                sectorId,
                completedAt: null, // Только активные (не завершённые) квесты
            });
            const now = Date.now();
            const activeQuests = [];
            for (const quest of quests) {
                const expiresAt = this.toMs(quest.expiresAt);
                // Проверяем, не истекло ли время
                if (now >= expiresAt) {
                    // Время истекло — удаляем запись квеста
                    await this.db.deleteDailyQuests({ id: quest.id });
                    continue;
                }
                const timeRemaining = Math.max(0, expiresAt - now);
                activeQuests.push({
                    id: quest.id,
                    sectorId: quest.sectorId,
                    questType: quest.questType,
                    killsRequired: quest.killsRequired,
                    killsCompleted: quest.killsCompleted,
                    timeLimitMinutes: quest.timeLimitMinutes,
                    startedAt: this.toMs(quest.startedAt),
                    expiresAt,
                    completedAt: null,
                    failedAt: null,
                    rewardExp: quest.rewardExp,
                    rewardTokens: quest.rewardTokens,
                    timeRemaining,
                });
            }
            return activeQuests;
        }
        catch (err) {
            console.error("Failed to get all active quests:", err);
            return [];
        }
    }
    /**
     * Увеличить счетчик убийств игроков для PvP квеста
     */
    async incrementPvpKills(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in incrementPvpKills");
                return null;
            }
            const quests = await this.db.getDailyQuests({
                userId,
                sectorId,
                questType: "pvp_kills",
                completedAt: null, // Только активные (не завершённые) квесты
            });
            if (quests.length === 0)
                return null;
            quests.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
            const quest = quests[0];
            const now = Date.now();
            const expiresAt = this.toMs(quest.expiresAt);
            // Проверяем, не истекло ли время
            if (now >= expiresAt) {
                // Время истекло — удаляем запись квеста
                await this.db.deleteDailyQuests({ id: quest.id });
                return null;
            }
            const newKillsCompleted = quest.killsCompleted + 1;
            await this.db.updateDailyQuest(quest.id, { killsCompleted: newKillsCompleted });
            // Проверяем, выполнено ли задание
            const isCompleted = newKillsCompleted >= quest.killsRequired;
            const timeRemaining = Math.max(0, expiresAt - now);
            return {
                id: quest.id,
                sectorId: quest.sectorId,
                questType: quest.questType,
                killsRequired: quest.killsRequired,
                killsCompleted: newKillsCompleted,
                timeLimitMinutes: quest.timeLimitMinutes,
                startedAt: this.toMs(quest.startedAt),
                expiresAt,
                completedAt: isCompleted ? now : null,
                failedAt: null,
                rewardExp: quest.rewardExp,
                rewardTokens: quest.rewardTokens,
                timeRemaining: isCompleted ? 0 : timeRemaining,
            };
        }
        catch (err) {
            console.error("Failed to increment PvP kills:", err);
            return null;
        }
    }
    /**
     * Провалить PvP квест (если игрок умер)
     */
    async failPvpQuest(userId, sectorId) {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in failPvpQuest");
                return false;
            }
            const quests = await this.db.getDailyQuests({
                userId,
                sectorId,
                questType: "pvp_kills",
                completedAt: null,
                failedAt: null,
            });
            if (quests.length === 0) {
                return false;
            }
            await this.db.updateDailyQuests({ failedAt: new Date() }, { id: quests.map(q => q.id) });
            return true;
        }
        catch (err) {
            console.error("Failed to fail PvP quest:", err);
            return false;
        }
    }
    /**
     * Сбросить все истекшие квесты (вызывается в 00:00)
     */
    async resetExpiredQuests() {
        try {
            if (!this.db) {
                console.error("QuestService: db is undefined in resetExpiredQuests");
                return;
            }
            const now = new Date();
            // Получаем все выполненные квесты (completedAt IS NOT NULL)
            const completedQuests = await this.db.getDailyQuests({
                completedAt: true,
            });
            // Собираем ID квестов, которые нужно оставить (самые последние по дате выполнения)
            const keepIdSet = new Set();
            let currentKey = null;
            for (const quest of completedQuests) {
                const key = `${quest.userId}|${quest.sectorId}|${quest.questType}`;
                if (key !== currentKey) {
                    // Новая группа - добавляем первый квест из этой группы
                    keepIdSet.add(quest.id);
                    currentKey = key;
                }
            }
            // Сбрасываем completedAt у самых последних квестов для каждой комбинации
            const idsToReset = completedQuests
                .filter(q => keepIdSet.has(q.id))
                .map(q => q.id);
            if (idsToReset.length > 0) {
                await this.db.updateDailyQuests({ completedAt: null }, { id: idsToReset });
            }
            // Удаляем все остальные выполненные квесты
            const idsToDelete = completedQuests
                .filter(q => !keepIdSet.has(q.id))
                .map(q => q.id);
            if (idsToDelete.length > 0) {
                await this.db.deleteDailyQuests({ id: idsToDelete });
            }
        }
        catch (err) {
            console.error("Failed to reset expired quests:", err);
        }
    }
}
exports.QuestService = QuestService;
