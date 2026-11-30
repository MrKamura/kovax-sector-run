import { DbService } from "./db.service";
import { PlayerService } from "./player.service";

export type QuestType = "mob_kills" | "pvp_kills";

export interface QuestProgress {
  id: number;
  sectorId: string;
  sectorName?: string; // Название сектора для отображения
  questType: QuestType;
  killsRequired: number;
  killsCompleted: number;
  timeLimitMinutes: number;
  startedAt: number;
  expiresAt: number;
  completedAt: number | null;
  failedAt: number | null;
  rewardExp: number;
  rewardTokens: number;
  timeRemaining: number; // milliseconds
  expired?: boolean; // Флаг, что квест истек по времени (не выполнен)
}

/** CamelCase shape returned by DbService daily-quest helpers / mapped from raw SQL. */
interface DailyQuestRow {
  id: number;
  userId: number;
  sectorId: string;
  questType: string;
  killsRequired: number;
  killsCompleted: number;
  timeLimitMinutes: number;
  startedAt: Date | string;
  expiresAt: Date | string;
  completedAt: Date | string | null;
  failedAt: Date | string | null;
  rewardExp: number;
  rewardTokens: number;
}

export class QuestService {
  constructor(
    private readonly db: DbService,
    private readonly player: PlayerService
  ) {}

  /** Map raw snake_case daily_quests row → camelCase. */
  private mapRawQuest(row: Record<string, any>): DailyQuestRow {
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

  private toMs(value: Date | string | number | null | undefined): number | null {
    if (value == null) return null;
    if (typeof value === "number") return value;
    return new Date(value).getTime();
  }

  /** Начало текущего дня по Москве (UTC+3) в UTC и начало следующего дня (для сброса квестов). */
  private getMoscowDayBounds(): { todayStartUTC: Date; tomorrowStart: Date } {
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
  async createQuest(userId: number, sectorId: string, questType: QuestType = "mob_kills"): Promise<QuestProgress | null> {
    try {
      if (!this.db) {
        console.error("QuestService: db is undefined in createQuest");
        return null;
      }

      const { todayStartUTC } = this.getMoscowDayBounds();
      const now = new Date();
      console.log(`[QuestService] createQuest: userId=${userId}, sectorId=${sectorId}, todayStartUTC=${todayStartUTC.toISOString()}`);

      // Проверяем, был ли квест этого типа уже выполнен сегодня в этом секторе
      const existingResult = await this.db.pool.query(
        `SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND quest_type = $3 AND started_at >= $4
         ORDER BY started_at DESC
         LIMIT 1`,
        [userId, sectorId, questType, todayStartUTC]
      );
      const existingToday = existingResult.rows[0]
        ? this.mapRawQuest(existingResult.rows[0])
        : null;

      console.log(`[QuestService] createQuest: existingToday for sector ${sectorId}, type ${questType}:`, existingToday ? {
        id: existingToday.id,
        sectorId: existingToday.sectorId,
        questType: existingToday.questType,
        completedAt: existingToday.completedAt,
        failedAt: existingToday.failedAt,
      } : 'null');

      // If this quest type was successfully completed today, do not allow creating again until next day
      const completedAtMs = this.toMs(existingToday?.completedAt);
      if (existingToday && completedAtMs != null && completedAtMs >= todayStartUTC.getTime()) {
        console.log(`[QuestService] createQuest: quest already completed today, existingToday.id=${existingToday.id}, completedAt=${new Date(completedAtMs).toISOString()}`);
        return null; // Квест уже успешно выполнен сегодня
      }

      // If there is an active quest of this type (not completed and not expired), return it
      if (existingToday && !existingToday.completedAt) {
        const expiresAt = this.toMs(existingToday.expiresAt)!;
        const nowMs = Date.now();

        // Проверяем, не истёк ли квест
        if (nowMs >= expiresAt) {
          console.log(`[QuestService] createQuest: quest ${existingToday.id} has expired (expiresAt=${new Date(expiresAt).toISOString()}), will create new one`);
          // Квест истёк — удаляем его из БД, чтобы можно было создать новый
          await this.db.deleteDailyQuests({ id: existingToday.id });
          // Продолжаем создание нового квеста ниже
        } else {
          const timeRemaining = Math.max(0, expiresAt - nowMs);
          return {
            id: existingToday.id,
            sectorId: existingToday.sectorId,
            questType: existingToday.questType as QuestType,
            killsRequired: existingToday.killsRequired,
            killsCompleted: existingToday.killsCompleted,
            timeLimitMinutes: existingToday.timeLimitMinutes,
            startedAt: this.toMs(existingToday.startedAt)!,
            expiresAt,
            completedAt: null,
            failedAt: null, // Отменённые квесты удаляются, поэтому всегда null
            rewardExp: existingToday.rewardExp,
            rewardTokens: existingToday.rewardTokens,
            timeRemaining,
          };
        }
      }

      // Параметры квеста в зависимости от типа
      let killsRequired: number;
      let timeLimitMinutes: number;
      let rewardExp: number;
      let rewardTokens: number;

      if (questType === "pvp_kills") {
        killsRequired = 3; // Убить 3 игроков
        timeLimitMinutes = 10; // 10 минут на выполнение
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
        startedAt: this.toMs(quest.startedAt)!,
        expiresAt: expiresAt.getTime(),
        completedAt: null,
        failedAt: quest.failedAt ? this.toMs(quest.failedAt) : null,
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
        console.error("QuestService: db is undefined in getOrCreateQuest");
        return null;
      }
      const now = new Date();

      // Для тестов: всегда создаем новый квест (бесконечное выполнение)
      // В продакшене нужно раскомментировать проверку на существующий квест
      /*
      const existing = await this.db.getDailyQuests({
        userId,
        sectorId,
        completedAt: null,
      });
      */

      // Создаем новый квест
      const timeLimitMinutes = 5; // Время на выполнение: 5 минут для убийства 20 мобов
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
        startedAt: this.toMs(quest.startedAt)!,
        expiresAt: expiresAt.getTime(),
        completedAt: null,
        failedAt: quest.failedAt ? this.toMs(quest.failedAt) : null,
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
        console.error("QuestService: db is undefined in incrementKills");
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
      const expiresAt = this.toMs(quest.expiresAt)!;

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
        startedAt: this.toMs(quest.startedAt)!,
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
        console.error("QuestService: db is undefined in getQuestById");
        return null;
      }
      const quest = await this.db.getDailyQuestById(questId);
      if (!quest) return null;

      const expiresAt = this.toMs(quest.expiresAt)!;
      const completedAt = this.toMs(quest.completedAt);
      const now = Date.now();
      const timeRemaining = completedAt ? 0 : Math.max(0, expiresAt - now);

      return {
        id: quest.id,
        sectorId: quest.sectorId,
        questType: quest.questType as QuestType,
        killsRequired: quest.killsRequired,
        killsCompleted: quest.killsCompleted,
        timeLimitMinutes: quest.timeLimitMinutes,
        startedAt: this.toMs(quest.startedAt)!,
        expiresAt,
        completedAt,
        failedAt: this.toMs(quest.failedAt),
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
        console.error("QuestService: db is undefined in completeQuest");
        return null;
      }
      const quest = await this.db.getDailyQuestById(questId);
      if (!quest || quest.completedAt) {
        console.log(`[QuestService] completeQuest: quest not found or already completed, questId=${questId}`);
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

      console.log(`[QuestService] Completing quest: id=${quest.id}, userId=${quest.userId}, sectorId=${quest.sectorId}`);
      const now = new Date();
      await this.db.updateDailyQuest(quest.id, { completedAt: now });
      console.log(`[QuestService] Quest completed: id=${quest.id}, completedAt=${now.toISOString()}`);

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
    } catch (err) {
      console.error("Failed to complete quest:", err);
      return null;
    }
  }

  /**
   * Получить информацию о квесте в секторе (статус, время до обновления и т.д.)
   * @param questType Если указан, возвращает информацию только для этого типа квеста. Если не указан, возвращает общую информацию.
   */
  async getQuestInfo(userId: number, sectorId: string, questType?: QuestType): Promise<{
    available: boolean;
    completedAt: number | null;
    timeUntilReset: number | null; // milliseconds until reset (midnight)
  }> {
    try {
      if (!this.db) {
        console.error("QuestService: db is undefined in getQuestInfo");
        return { available: false, completedAt: null, timeUntilReset: null };
      }
      const { todayStartUTC, tomorrowStart } = this.getMoscowDayBounds();
      const now = new Date();
      console.log(`[QuestService] getQuestInfo: userId=${userId}, sectorId=${sectorId}, questType=${questType || 'all'}, todayStartUTC=${todayStartUTC.toISOString()}, now=${now.toISOString()}`);

      // Проверяем квесты для этого сектора сегодня (только указанного типа, если указан)
      let existingResult;
      if (questType) {
        existingResult = await this.db.pool.query(
          `SELECT * FROM daily_quests
           WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3 AND quest_type = $4
           ORDER BY started_at DESC`,
          [userId, sectorId, todayStartUTC, questType]
        );
      } else {
        existingResult = await this.db.pool.query(
          `SELECT * FROM daily_quests
           WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3
           ORDER BY started_at DESC`,
          [userId, sectorId, todayStartUTC]
        );
      }
      const existingToday = existingResult.rows.map((row: Record<string, any>) => this.mapRawQuest(row));

      console.log(`[QuestService] getQuestInfo result for sector ${sectorId}${questType ? `, type ${questType}` : ''}:`, existingToday.length, 'quest(s) found');

      // Проверяем, есть ли активные квесты (не завершённые)
      // Отменённые/истёкшие квесты удаляются из БД, поэтому проверка failedAt не нужна
      const hasActiveQuest = existingToday.some(q => !q.completedAt);

      // Если есть активные квесты, квесты доступны
      if (hasActiveQuest) {
        console.log(`[QuestService] Quest available for sector ${sectorId}${questType ? `, type ${questType}` : ''} (has active quests)`);
        return {
          available: true,
          completedAt: null,
          timeUntilReset: null,
        };
      }

      // Если есть завершенные квесты, находим самый последний для времени завершения
      const completedQuests = existingToday.filter(q => q.completedAt);
      if (completedQuests.length > 0) {
        // Берем самый последний завершенный квест
        const lastCompleted = completedQuests[0];
        const timeUntilReset = tomorrowStart.getTime() - Date.now();
        console.log(`[QuestService] Quest${questType ? ` (type ${questType})` : 's'} completed for sector ${sectorId}, timeUntilReset=${timeUntilReset}`);
        return {
          available: false,
          completedAt: this.toMs(lastCompleted.completedAt),
          timeUntilReset: Math.max(0, timeUntilReset),
        };
      }

      // Нет квестов сегодня - доступны
      console.log(`[QuestService] Quest available for sector ${sectorId}${questType ? `, type ${questType}` : ''} (no quests today)`);
      return {
        available: true,
        completedAt: null,
        timeUntilReset: null,
      };
    } catch (err) {
      console.error("Failed to get quest info:", err);
      return { available: false, completedAt: null, timeUntilReset: null };
    }
  }

  /**
   * Проверить, доступен ли квест для пользователя в секторе
   * Возвращает true, если можно создать новый квест (не выполнен сегодня)
   */
  async isQuestAvailable(userId: number, sectorId: string): Promise<boolean> {
    try {
      if (!this.db) {
        console.error("QuestService: db is undefined in isQuestAvailable");
        return false;
      }
      const { todayStartUTC } = this.getMoscowDayBounds();
      // Проверяем все квесты для этого сектора
      const existingResult = await this.db.pool.query(
        `SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3
         ORDER BY started_at DESC`,
        [userId, sectorId, todayStartUTC]
      );
      const existingToday = existingResult.rows.map((row: Record<string, any>) => this.mapRawQuest(row));

      // If there is any active quest, quests are available
      // Отменённые/истёкшие квесты удаляются из БД, поэтому проверка failedAt не нужна
      const hasActiveQuest = existingToday.some(q => !q.completedAt);
      if (hasActiveQuest) {
        return true;
      }

      // Check per quest type: unavailable only if both types are successfully completed today
      const mobCompleted = existingToday.some(q => q.questType === "mob_kills" && q.completedAt);
      const pvpCompleted = existingToday.some(q => q.questType === "pvp_kills" && q.completedAt);
      if (mobCompleted && pvpCompleted) {
        return false; // Both completed today, no quests until next day
      }
      // At least one type can be taken (either not completed or only failed/canceled)
      return true;
    } catch (err) {
      console.error("Failed to check quest availability:", err);
      return false;
    }
  }

  /**
   * Получить активный квест для пользователя в секторе
   */
  async getActiveQuest(userId: number, sectorId: string): Promise<QuestProgress | null> {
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

      if (quests.length === 0) return null;

      const now = Date.now();
      const activeQuests: QuestProgress[] = [];

      for (const quest of quests) {
        const expiresAt = this.toMs(quest.expiresAt)!;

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
          startedAt: this.toMs(quest.startedAt)!,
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
   * Отменить активный квест для пользователя в секторе
   * Удаляет запись квеста, чтобы пользователь мог взять его снова
   * @param questType Если указан, отменяет только квест этого типа. Если не указан, отменяет все активные квесты (для совместимости при переходе в другой сектор)
   */
  async cancelQuest(userId: number, sectorId: string, questType?: QuestType): Promise<boolean> {
    try {
      if (!this.db) {
        console.error("QuestService: db is undefined in cancelQuest");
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
        console.log(`[QuestService] Cancelled (deleted) 0 quest(s) for user ${userId} in sector ${sectorId}${questType ? ` (type: ${questType})` : ' (all types)'}`);
        return false;
      }

      // Удаляем запись квеста вместо пометки failedAt - так пользователь может взять квест снова
      await this.db.deleteDailyQuests({ id: quests.map(q => q.id) });

      console.log(`[QuestService] Cancelled (deleted) ${quests.length} quest(s) for user ${userId} in sector ${sectorId}${questType ? ` (type: ${questType})` : ' (all types)'}`);
      return true;
    } catch (err) {
      console.error("Failed to cancel quest:", err);
      return false;
    }
  }

  /**
   * Получить все активные квесты для пользователя в секторе
   */
  async getAllActiveQuests(userId: number, sectorId: string): Promise<QuestProgress[]> {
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
      const activeQuests: QuestProgress[] = [];

      for (const quest of quests) {
        const expiresAt = this.toMs(quest.expiresAt)!;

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
          startedAt: this.toMs(quest.startedAt)!,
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
        console.error("QuestService: db is undefined in incrementPvpKills");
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
      const expiresAt = this.toMs(quest.expiresAt)!;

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
        startedAt: this.toMs(quest.startedAt)!,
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
   * Провалить PvP квест (если игрок умер)
   */
  async failPvpQuest(userId: number, sectorId: string): Promise<boolean> {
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
        console.log(`[QuestService] Failed 0 PvP quest(s) for user ${userId} in sector ${sectorId}`);
        return false;
      }

      await this.db.updateDailyQuests(
        { failedAt: new Date() },
        { id: quests.map(q => q.id) }
      );

      console.log(`[QuestService] Failed ${quests.length} PvP quest(s) for user ${userId} in sector ${sectorId}`);
      return true;
    } catch (err) {
      console.error("Failed to fail PvP quest:", err);
      return false;
    }
  }

  /**
   * Сбросить все истекшие квесты (вызывается в 00:00)
   */
  async resetExpiredQuests(): Promise<void> {
    try {
      if (!this.db) {
        console.error("QuestService: db is undefined in resetExpiredQuests");
        return;
      }
      const now = new Date();

      console.log(`QuestService: resetExpiredQuests - starting at ${now.toISOString()}`);

      // Получаем все выполненные квесты (completedAt IS NOT NULL)
      const completedQuests = await this.db.getDailyQuests({
        completedAt: true,
      });

      // Собираем ID квестов, которые нужно оставить (самые последние по дате выполнения)
      const keepIdSet = new Set<number>();
      let currentKey: string | null = null;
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
        console.log(`QuestService: resetExpiredQuests - reset ${idsToReset.length} completed quests`);
      }

      // Удаляем все остальные выполненные квесты
      const idsToDelete = completedQuests
        .filter(q => !keepIdSet.has(q.id))
        .map(q => q.id);

      if (idsToDelete.length > 0) {
        await this.db.deleteDailyQuests({ id: idsToDelete });
        console.log(`QuestService: resetExpiredQuests - deleted ${idsToDelete.length} old completed quests`);
      }

      console.log(`QuestService: resetExpiredQuests - completed at ${now.toISOString()}`);
    } catch (err) {
      console.error("Failed to reset expired quests:", err);
    }
  }
}
