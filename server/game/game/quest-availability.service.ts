import { DbService } from "./db.service";
import { QuestType, QuestProgress } from "./quest-types";
import { mapRawQuest, toMs, getMoscowDayBounds } from "./quest-mappers";

export class QuestAvailabilityService {
  constructor(private readonly db: DbService) {}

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
        console.error("QuestAvailabilityService: db is undefined in getQuestInfo");
        return { available: false, completedAt: null, timeUntilReset: null };
      }
      const { todayStartUTC, tomorrowStart } = getMoscowDayBounds();
      const now = new Date();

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
      const existingToday = existingResult.rows.map((row: Record<string, any>) => mapRawQuest(row));
      const timeUntilReset = Math.max(0, tomorrowStart.getTime() - now.getTime());

      // available = можно взять новый квест (не «уже активен»).
      const ofType = (type: QuestType) =>
        existingToday.filter((q) => q.questType === type);
      const isActive = (type: QuestType) =>
        ofType(type).some((q) => !q.completedAt);
      const completedOf = (type: QuestType) =>
        ofType(type).find((q) => q.completedAt);

      if (questType) {
        if (isActive(questType)) {
          return { available: false, completedAt: null, timeUntilReset: null };
        }
        const done = completedOf(questType);
        if (done) {
          return {
            available: false,
            completedAt: toMs(done.completedAt),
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
        completedAt: lastCompleted ? toMs(lastCompleted.completedAt) : null,
        timeUntilReset: lastCompleted ? timeUntilReset : null,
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
        console.error("QuestAvailabilityService: db is undefined in isQuestAvailable");
        return false;
      }
      const { todayStartUTC } = getMoscowDayBounds();
      // Проверяем все квесты для этого сектора
      const existingResult = await this.db.pool.query(
        `SELECT * FROM daily_quests
         WHERE user_id = $1 AND sector_id = $2 AND started_at >= $3
         ORDER BY started_at DESC`,
        [userId, sectorId, todayStartUTC]
      );
      const existingToday = existingResult.rows.map((row: Record<string, any>) => mapRawQuest(row));

      // true only if at least one quest type can still be started (not active, not completed today)
      const mobActive = existingToday.some(
        (q) => q.questType === "mob_kills" && !q.completedAt
      );
      const pvpActive = existingToday.some(
        (q) => q.questType === "pvp_kills" && !q.completedAt
      );
      const mobCompleted = existingToday.some(
        (q) => q.questType === "mob_kills" && q.completedAt
      );
      const pvpCompleted = existingToday.some(
        (q) => q.questType === "pvp_kills" && q.completedAt
      );
      const canStartMob = !mobActive && !mobCompleted;
      const canStartPvp = !pvpActive && !pvpCompleted;
      return canStartMob || canStartPvp;
    } catch (err) {
      console.error("Failed to check quest availability:", err);
      return false;
    }
  }
}