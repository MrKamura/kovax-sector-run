import { DbService } from "./db.service";
import { PlayerService } from "./player.service";
import { QuestType, QuestProgress } from "./quest-types";
import { mapRawQuest, toMs, getMoscowDayBounds } from "./quest-mappers";

export class QuestProgressService {
  constructor(
    private readonly db: DbService,
    private readonly player: PlayerService
  ) {}

  /**
   * Создать новый квест для пользователя в секторе
   * @param questType Тип квеста: "mob_kills" или "pvp_kills"
   */
  async createQuest(userId: number, sectorId: string, questType: QuestType = "mob_kills"): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in createQuest");
        return null;
      }

      const { todayStartUTC } = getMoscowDayBounds();
      const now = new Date();

      // Check if quest was completed today
      const existingResult = await this.db.pool.query(
        `SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND quest_type = $3 AND started_at >= $4
         ORDER BY started_at DESC
         LIMIT 1`,
        [userId, sectorId, questType, todayStartUTC]
      );
      const existingToday = existingResult.rows[0]
        ? mapRawQuest(existingResult.rows[0])
        : null;

      // If this quest type was successfully completed today, do not allow creating again until next day
      const completedAtMs = toMs(existingToday?.completedAt);
      if (existingToday && completedAtMs != null && completedAtMs >= todayStartUTC.getTime()) {
        return null; // Квест уже успешно выполнен сегодня
      }

      // Check for active quest
      if (existingToday && !existingToday.completedAt) {
        const expiresAt = toMs(existingToday.expiresAt)!;
        const nowMs = Date.now();

        // Проверяем, не истёк ли квест
        if (nowMs >= expiresAt) {
          // Expired quest - delete and create new
          await this.db.deleteDailyQuests({ id: existingToday.id });
          // Continue with new quest creation
        } else {
          const timeRemaining = Math.max(0, expiresAt - nowMs);
          return {
            id: existingToday.id,
            sectorId: existingToday.sectorId,
            questType: existingToday.questType as QuestType,
            killsRequired: existingToday.killsRequired,
            killsCompleted: existingToday.killsCompleted,
            timeLimitMinutes: existingToday.timeLimitMinutes,
            startedAt: toMs(existingToday.startedAt)!,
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
      let killsRequired: number;
      let timeLimitMinutes: number;
      let rewardExp: number;
      let rewardTokens: number;

      if (questType === "pvp_kills") {
        killsRequired = 3; // PvP kills required
        timeLimitMinutes = 10; // Time limit minutes
        rewardExp = 500;
        rewardTokens = 150;
      } else {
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
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: quest.killsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: toMs(quest.startedAt)!,
        expiresAt: expiresAt.getTime(),
        completedAt: null,
        failedAt: quest.failedAt ? toMs(quest.failedAt) : null,
        rewardExp: quest.rewardExp,
        rewardTokens: quest.rewardTokens,
        timeRemaining: timeLimitMinutes * 60 * 1000,
      };
    } catch (err) {
      console.error("Failed to create quest:", err);
      return null;
    }
  }

  /**
   * Получить или создать активный квест для пользователя в секторе
   * Для тестов: создает новый квест каждый раз (бесконечное выполнение)
   * @deprecated Используйте createQuest для явного создания квеста
   */
  async getOrCreateQuest(userId: number, sectorId: string): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in getOrCreateQuest");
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
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: quest.killsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: toMs(quest.startedAt)!,
        expiresAt: expiresAt.getTime(),
        completedAt: null,
        failedAt: quest.failedAt ? toMs(quest.failedAt) : null,
        rewardExp: quest.rewardExp,
        rewardTokens: quest.rewardTokens,
        timeRemaining: timeLimitMinutes * 60 * 1000,
      };
    } catch (err) {
      console.error("Failed to get or create quest:", err);
      return null;
    }
  }

  /**
   * Увеличить счетчик убийств для квеста
   */
  async incrementKills(userId: number, sectorId: string): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in incrementKills");
        return null;
      }
      const quests = await this.db.getDailyQuests({
        userId,
        sectorId,
        questType: "mob_kills",
        completedAt: null, // Только активные (не завершённые) квесты
      });

      if (quests.length === 0) return null;

      quests.sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      const quest = quests[0];

      const now = Date.now();
      const expiresAt = toMs(quest.expiresAt)!;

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
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: newKillsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: toMs(quest.startedAt)!,
        expiresAt,
        completedAt: isCompleted ? now : null, // Помечаем как выполненный с текущим временем, если достигнут лимит
        failedAt: null,
        rewardExp: quest.rewardExp,
        rewardTokens: quest.rewardTokens,
        timeRemaining: isCompleted ? 0 : timeRemaining,
      };
    } catch (err) {
      console.error("Failed to increment kills:", err);
      return null;
    }
  }

  /**
   * Получить квест по ID
   */
  async getQuestById(questId: number): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in getQuestById");
        return null;
      }
      const quest = await this.db.getDailyQuestById(questId);
      if (!quest) return null;

      const expiresAt = toMs(quest.expiresAt)!;
      const completedAt = toMs(quest.completedAt);
      const now = Date.now();
      const timeRemaining = completedAt ? 0 : Math.max(0, expiresAt - now);

      return {
        id: quest.id,
        sectorId: quest.sectorId,
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: quest.killsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: toMs(quest.startedAt)!,
        expiresAt,
        completedAt,
        failedAt: toMs(quest.failedAt),
        rewardExp: quest.rewardExp,
        rewardTokens: quest.rewardTokens,
        timeRemaining,
      };
    } catch (err) {
      console.error("Failed to get quest by id:", err);
      return null;
    }
  }

  /**
   * Завершить квест и выдать награду
   */
  async completeQuest(questId: number, userId: number, sectorId: string, _shipChoice?: string | null): Promise<{ exp?: number; tokens?: number } | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in completeQuest");
        return null;
      }
      const quest = await this.db.getDailyQuestById(questId);
      if (!quest || quest.completedAt) {
        return null;
      }

      // Проверяем, что квест принадлежит правильному пользователю и сектору
      if (quest.userId !== userId) {
        console.error(`[QuestProgressService] completeQuest: userId mismatch: quest.userId=${quest.userId}, userId=${userId}`);
        return null;
      }
      if (quest.sectorId !== sectorId) {
        console.error(`[QuestProgressService] completeQuest: sectorId mismatch: quest.sectorId=${quest.sectorId}, sectorId=${sectorId}`);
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
      } catch (err) {
        console.error("[QuestProgressService] Failed to record user_quest_completion:", err);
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
    } catch (err) {
      console.error("Failed to complete quest:", err);
      return null;
    }
  }

  /**
   * Получить активный квест для пользователя в секторе
   */
  async getActiveQuest(userId: number, sectorId: string): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined");
        return null;
      }
      // Получаем все активные квесты для пользователя в секторе (только не завершённые)
      const quests = await this.db.getDailyQuests({
        userId,
        sectorId,
        completedAt: null, // Только активные (не завершённые) квесты
      });

      if (quests.length === 0) return null;

      const now = Date.now();
      const activeQuests: QuestProgress[] = [];

      for (const quest of quests) {
        const expiresAt = toMs(quest.expiresAt)!;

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
          questType: quest.questType as QuestType,
          killsRequired: quest.killsRequired,
          killsCompleted: quest.killsCompleted,
          timeLimitMinutes: quest.timeLimitMinutes,
          startedAt: toMs(quest.startedAt)!,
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
    } catch (err) {
      console.error("Failed to get active quest:", err);
      return null;
    }
  }

  /**
   * Получить все активные квесты для пользователя в секторе
   */
  async getAllActiveQuests(userId: number, sectorId: string): Promise<QuestProgress[]> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in getAllActiveQuests");
        return [];
      }
      const quests = await this.db.getDailyQuests({
        userId,
        sectorId,
        completedAt: null, // Только активные (не завершённые) квесты
      });

      const now = Date.now();
      const activeQuests: QuestProgress[] = [];

      for (const quest of quests) {
        const expiresAt = toMs(quest.expiresAt)!;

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
          questType: quest.questType as QuestType,
          killsRequired: quest.killsRequired,
          killsCompleted: quest.killsCompleted,
          timeLimitMinutes: quest.timeLimitMinutes,
          startedAt: toMs(quest.startedAt)!,
          expiresAt,
          completedAt: null,
          failedAt: null,
          rewardExp: quest.rewardExp,
          rewardTokens: quest.rewardTokens,
          timeRemaining,
        });
      }

      return activeQuests;
    } catch (err) {
      console.error("Failed to get all active quests:", err);
      return [];
    }
  }

  /**
   * Увеличить счетчик убийств игроков для PvP квеста
   */
  async incrementPvpKills(userId: number, sectorId: string): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in incrementPvpKills");
        return null;
      }
      const quests = await this.db.getDailyQuests({
        userId,
        sectorId,
        questType: "pvp_kills",
        completedAt: null, // Только активные (не завершённые) квесты
      });

      if (quests.length === 0) return null;

      quests.sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      const quest = quests[0];

      const now = Date.now();
      const expiresAt = toMs(quest.expiresAt)!;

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
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: newKillsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: toMs(quest.startedAt)!,
        expiresAt,
        completedAt: isCompleted ? now : null,
        failedAt: null,
        rewardExp: quest.rewardExp,
        rewardTokens: quest.rewardTokens,
        timeRemaining: isCompleted ? 0 : timeRemaining,
      };
    } catch (err) {
      console.error("Failed to increment PvP kills:", err);
      return null;
    }
  }

  /**
   * Отменить активный квест для пользователя в секторе
   * Удаляет запись квеста, чтобы пользователь мог взять его снова
   * @param questType Если указан, отменяет только квест этого типа. Если не указан, отменяет все активные квесты (для совместимости при переходе в другой сектор)
   */
  async cancelQuest(userId: number, sectorId: string, questType?: QuestType): Promise<boolean> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in cancelQuest");
        return false;
      }
      // Удаляем активные квесты в секторе (только указанного типа, если указан)
      // Удаляем только активные (не завершённые) квесты, чтобы пользователь мог взять их снова
      const whereClause: { userId: number; sectorId: string; completedAt: null; questType?: QuestType } = {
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
    } catch (err) {
      console.error("Failed to cancel quest:", err);
      return false;
    }
  }

  /**
   * Провалить PvP квест (если игрок умер)
   */
  async failPvpQuest(userId: number, sectorId: string): Promise<boolean> {
    try {
      if (!this.db) {
        console.error("QuestProgressService: db is undefined in failPvpQuest");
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

      await this.db.updateDailyQuests(
        { failedAt: new Date() },
        { id: quests.map(q => q.id) }
      );

      return true;
    } catch (err) {
      console.error("Failed to fail PvP quest:", err);
      return false;
    }
  }
}