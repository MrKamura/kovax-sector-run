import { DailyQuestRow } from "./quest-types";

/** Map raw snake_case daily_quests row → camelCase. */
export function mapRawQuest(row: Record<string, any>): DailyQuestRow {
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

export function toMs(value: Date | string | number | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value === "number") return value;
  return new Date(value).getTime();
}

/** Начало текущего дня по Москве (UTC+3) в UTC и начало следующего дня (для сброса квестов). */
export function getMoscowDayBounds(): { todayStartUTC: Date; tomorrowStart: Date } {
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