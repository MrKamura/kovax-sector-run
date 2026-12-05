import { DbService } from "./db.service";
import { PlayerService } from "./player.service";
import { QuestAvailabilityService } from "./quest-availability.service";
import { QuestProgressService } from "./quest-progress.service";
import { QuestResetService } from "./quest-reset.service";

export type { QuestType, QuestProgress, DailyQuestRow } from "./quest-types";

/**
 * Facade over the three quest sub-services (Availability / Progress / Reset).
 * Public API is unchanged — all callers keep using `services.quest.*`.
 */
export class QuestService {
  private readonly availability: QuestAvailabilityService;
  private readonly progress: QuestProgressService;
  private readonly reset: QuestResetService;

  constructor(
    private readonly db: DbService,
    private readonly player: PlayerService
  ) {
    this.availability = new QuestAvailabilityService(db);
    this.progress = new QuestProgressService(db, player);
    this.reset = new QuestResetService(db);
  }

  // ---- Availability ----

  async getQuestInfo(userId: number, sectorId: string, questType?: import("./quest-types").QuestType) {
    return this.availability.getQuestInfo(userId, sectorId, questType);
  }

  async isQuestAvailable(userId: number, sectorId: string): Promise<boolean> {
    return this.availability.isQuestAvailable(userId, sectorId);
  }

  // ---- Progress ----

  async createQuest(userId: number, sectorId: string, questType?: import("./quest-types").QuestType) {
    return this.progress.createQuest(userId, sectorId, questType);
  }

  async getOrCreateQuest(userId: number, sectorId: string) {
    return this.progress.getOrCreateQuest(userId, sectorId);
  }

  async incrementKills(userId: number, sectorId: string) {
    return this.progress.incrementKills(userId, sectorId);
  }

  async getQuestById(questId: number) {
    return this.progress.getQuestById(questId);
  }

  async completeQuest(questId: number, userId: number, sectorId: string, _shipChoice?: string | null) {
    return this.progress.completeQuest(questId, userId, sectorId, _shipChoice);
  }

  async getActiveQuest(userId: number, sectorId: string) {
    return this.progress.getActiveQuest(userId, sectorId);
  }

  async getAllActiveQuests(userId: number, sectorId: string) {
    return this.progress.getAllActiveQuests(userId, sectorId);
  }

  async incrementPvpKills(userId: number, sectorId: string) {
    return this.progress.incrementPvpKills(userId, sectorId);
  }

  async failPvpQuest(userId: number, sectorId: string): Promise<boolean> {
    return this.progress.failPvpQuest(userId, sectorId);
  }

  async cancelQuest(userId: number, sectorId: string, questType?: import("./quest-types").QuestType): Promise<boolean> {
    return this.progress.cancelQuest(userId, sectorId, questType);
  }

  // ---- Reset ----

  async resetExpiredQuests(): Promise<void> {
    return this.reset.resetExpiredQuests();
  }
}