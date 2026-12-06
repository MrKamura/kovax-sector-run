import { DbService } from "./db.service";

export class QuestResetService {
  constructor(private readonly db: DbService) {}

  /**
   * Сбросить все истекшие квесты (вызывается в 00:00)
   * 
   * Удаляет выполненные квесты, оставляя только самые свежие для каждой комбинации.
   * НЕ сбрасывает completedAt, чтобы не нарушать уникальный индекс на активные квесты.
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

      // Сортируем по дате выполнения (самые свежие первыми)
      const sortedQuests = [...completedQuests].sort((a, b) => {
        const dateA = a.completedAt ? new Date(a.completedAt).getTime() : 0;
        const dateB = b.completedAt ? new Date(b.completedAt).getTime() : 0;
        return dateB - dateA;
      });

      // Собираем ID квестов, которые нужно оставить (самые последние по дате выполнения)
      const keepIdSet = new Set<number>();
      const seenKeys = new Set<string>();
      
      for (const quest of sortedQuests) {
        const key = `${quest.userId}|${quest.sectorId}|${quest.questType}`;
        if (!seenKeys.has(key)) {
          keepIdSet.add(quest.id);
          seenKeys.add(key);
        }
      }

      // Удаляем все выполненные квесты, кроме самых свежих для каждой комбинации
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