import { DbService } from "./db.service";

export class QuestResetService {
  constructor(private readonly db: DbService) {}

  /**
   * Сбросить все истекшие квесты (вызывается в 00:00)
   */
  async resetExpiredQuests(): Promise<void> {
    try {
      if (!this.db) {
        console.error("QuestResetService: db is undefined in resetExpiredQuests");
        return;
      }
      const now = new Date();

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
      }

      // Удаляем все остальные выполненные квесты
      const idsToDelete = completedQuests
        .filter(q => !keepIdSet.has(q.id))
        .map(q => q.id);

      if (idsToDelete.length > 0) {
        await this.db.deleteDailyQuests({ id: idsToDelete });
      }
    } catch (err) {
      console.error("Failed to reset expired quests:", err);
    }
  }
}