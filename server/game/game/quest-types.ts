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
  expired?: boolean; // Quest expired flag
}

/** CamelCase shape returned by DbService daily-quest helpers / mapped from raw SQL. */
export interface DailyQuestRow {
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