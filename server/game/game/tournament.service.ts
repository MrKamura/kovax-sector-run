import { DbService } from "./db.service";
import type { TournamentCategory } from "./tournament.constants";
import {
  TOURNAMENT_CATEGORY_COLUMN as COL_MAP,
  LEADERBOARD_TOP as DEFAULT_TOP,
  TOP_WINNERS_COUNT as TOP_3,
  RATING_POINTS_MOB_LEVEL,
  RATING_POINTS_PVP_BASE,
  RATING_POINTS_PVP_PER_LEVEL,
  RATING_POINTS_QUEST,
} from "./tournament.constants";

const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Raw player_tournament_stats row (snake_case, matching live DB). */
type StatsRow = {
  user_id: number;
  monster_kills_total: number;
  monster_kills_week: number;
  monster_streak_best: number;
  monster_streak_current: number;
  quest_completions_week: number;
  pvp_kills_total: number;
  pvp_kills_week: number;
  pvp_streak_best: number;
  pvp_streak_current: number;
  revenge_kills_week: number;
  week_start_utc: Date;
  created_at: Date;
  updated_at: Date;
  rating_pve_total: number;
  rating_pve_week: number;
  rating_pvp_total: number;
  rating_pvp_week: number;
  rating_social_total: number;
  rating_social_week: number;
  rating_total: number;
  rating_week: number;
};

/** Whitelisted ORDER BY column from TOURNAMENT_CATEGORY_COLUMN only. */
function categoryColumn(category: TournamentCategory): string | null {
  const col = COL_MAP[category];
  return col || null;
}

export class TournamentService {
  constructor(private readonly db: DbService) {}

  /** Start of current week (Monday 00:00 Moscow) as UTC Date */
  getWeekStartUTC(): Date {
    const now = new Date();
    const msk = new Date(now.getTime() + MOSCOW_OFFSET_MS);
    const day = msk.getUTCDay(); // 0 Sun, 1 Mon, ...
    const daysSinceMonday = day === 0 ? 6 : day - 1;
    const mondayNoon = new Date(msk);
    mondayNoon.setUTCDate(msk.getUTCDate() - daysSinceMonday);
    mondayNoon.setUTCHours(0, 0, 0, 0);
    return new Date(mondayNoon.getTime() - MOSCOW_OFFSET_MS);
  }

  private async getOrCreateStats(userId: number): Promise<StatsRow | null> {
    if (this.db.pool_ended) return null;
    const weekStart = this.getWeekStartUTC();
    const existing = await this.db.pool.query(
      `SELECT * FROM player_tournament_stats WHERE user_id = $1`,
      [userId]
    );
    let row = (existing.rows[0] as StatsRow | undefined) ?? null;
    if (!row) {
      const now = new Date();
      const inserted = await this.db.pool.query(
        `INSERT INTO player_tournament_stats (
           user_id, monster_kills_total, monster_kills_week, monster_streak_best, monster_streak_current,
           quest_completions_week, pvp_kills_total, pvp_kills_week, pvp_streak_best, pvp_streak_current,
           revenge_kills_week, week_start_utc, created_at, updated_at,
           rating_pve_total, rating_pve_week, rating_pvp_total, rating_pvp_week,
           rating_social_total, rating_social_week, rating_total, rating_week
         ) VALUES (
           $1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, $2, $3, $3, 0, 0, 0, 0, 0, 0, 0, 0
         )
         RETURNING *`,
        [userId, weekStart, now]
      );
      return (inserted.rows[0] as StatsRow) ?? null;
    }
    const rowWeek = new Date(row.week_start_utc).getTime();
    const currentWeek = weekStart.getTime();
    if (rowWeek < currentWeek) {
      const updated = await this.db.pool.query(
        `UPDATE player_tournament_stats SET
           week_start_utc = $1,
           monster_kills_week = 0,
           quest_completions_week = 0,
           pvp_kills_week = 0,
           revenge_kills_week = 0,
           rating_pve_week = 0,
           rating_pvp_week = 0,
           rating_social_week = 0,
           rating_week = 0,
           updated_at = $2
         WHERE user_id = $3
         RETURNING *`,
        [weekStart, new Date(), userId]
      );
      row = (updated.rows[0] as StatsRow) ?? row;
    }
    return row;
  }

  /** Snapshot for keeper evolution playstyle (week + totals). */
  async getPlaystyleKillStats(userId: number): Promise<{
    mobKillsWeek: number;
    mobKillsTotal: number;
    pvpKillsWeek: number;
    pvpKillsTotal: number;
    revengeKillsWeek: number;
  }> {
    const empty = {
      mobKillsWeek: 0,
      mobKillsTotal: 0,
      pvpKillsWeek: 0,
      pvpKillsTotal: 0,
      revengeKillsWeek: 0,
    };
    const row = await this.getOrCreateStats(userId);
    if (!row) return empty;
    return {
      mobKillsWeek: Number(row.monster_kills_week) || 0,
      mobKillsTotal: Number(row.monster_kills_total) || 0,
      pvpKillsWeek: Number(row.pvp_kills_week) || 0,
      pvpKillsTotal: Number(row.pvp_kills_total) || 0,
      revengeKillsWeek: Number(row.revenge_kills_week) || 0,
    };
  }

  async recordMobKill(userId: number, mobLevel: number = 1): Promise<void> {
    const row = await this.getOrCreateStats(userId);
    if (!row) return;
    const level = Math.max(1, Math.floor(mobLevel));
    const points = RATING_POINTS_MOB_LEVEL * level;
    const nextTotal = (row.monster_kills_total || 0) + 1;
    const nextWeek = (row.monster_kills_week || 0) + 1;
    const nextCurrent = (row.monster_streak_current || 0) + 1;
    const nextBest = Math.max(row.monster_streak_best || 0, nextCurrent);
    const rPveT = (row.rating_pve_total ?? 0) + points;
    const rPveW = (row.rating_pve_week ?? 0) + points;
    const rTotal = (row.rating_total ?? 0) + points;
    const rWeek = (row.rating_week ?? 0) + points;
    await this.db.pool.query(
      `UPDATE player_tournament_stats SET
         monster_kills_total = $1,
         monster_kills_week = $2,
         monster_streak_current = $3,
         monster_streak_best = $4,
         rating_pve_total = $5,
         rating_pve_week = $6,
         rating_total = $7,
         rating_week = $8,
         updated_at = $9
       WHERE user_id = $10`,
      [nextTotal, nextWeek, nextCurrent, nextBest, rPveT, rPveW, rTotal, rWeek, new Date(), userId]
    );
  }

  async recordPvpKill(userId: number, victimLevel: number = 1): Promise<void> {
    const row = await this.getOrCreateStats(userId);
    if (!row) return;
    const level = Math.max(1, Math.floor(victimLevel));
    const points = RATING_POINTS_PVP_BASE + RATING_POINTS_PVP_PER_LEVEL * level;
    const nextTotal = (row.pvp_kills_total || 0) + 1;
    const nextWeek = (row.pvp_kills_week || 0) + 1;
    const nextCurrent = (row.pvp_streak_current || 0) + 1;
    const nextBest = Math.max(row.pvp_streak_best || 0, nextCurrent);
    const rPvpT = (row.rating_pvp_total ?? 0) + points;
    const rPvpW = (row.rating_pvp_week ?? 0) + points;
    const rTotal = (row.rating_total ?? 0) + points;
    const rWeek = (row.rating_week ?? 0) + points;
    await this.db.pool.query(
      `UPDATE player_tournament_stats SET
         pvp_kills_total = $1,
         pvp_kills_week = $2,
         pvp_streak_current = $3,
         pvp_streak_best = $4,
         rating_pvp_total = $5,
         rating_pvp_week = $6,
         rating_total = $7,
         rating_week = $8,
         updated_at = $9
       WHERE user_id = $10`,
      [nextTotal, nextWeek, nextCurrent, nextBest, rPvpT, rPvpW, rTotal, rWeek, new Date(), userId]
    );
  }

  async recordRevengeKill(userId: number): Promise<void> {
    const row = await this.getOrCreateStats(userId);
    if (!row) return;
    await this.db.pool.query(
      `UPDATE player_tournament_stats SET
         revenge_kills_week = $1,
         updated_at = $2
       WHERE user_id = $3`,
      [(row.revenge_kills_week || 0) + 1, new Date(), userId]
    );
  }

  /** On death: reset current streaks (PvE death resets monster streak; PvP also resets pvp streak) */
  async recordDeath(userId: number, pvpDeath: boolean): Promise<void> {
    const row = await this.getOrCreateStats(userId);
    if (!row) return;
    if (pvpDeath) {
      await this.db.pool.query(
        `UPDATE player_tournament_stats SET
           monster_streak_current = 0,
           pvp_streak_current = 0,
           updated_at = $1
         WHERE user_id = $2`,
        [new Date(), userId]
      );
    } else {
      await this.db.pool.query(
        `UPDATE player_tournament_stats SET
           monster_streak_current = 0,
           updated_at = $1
         WHERE user_id = $2`,
        [new Date(), userId]
      );
    }
  }

  async recordQuestComplete(userId: number): Promise<void> {
    const row = await this.getOrCreateStats(userId);
    if (!row) return;
    const points = RATING_POINTS_QUEST;
    const rSocialT = (row.rating_social_total ?? 0) + points;
    const rSocialW = (row.rating_social_week ?? 0) + points;
    const rTotal = (row.rating_total ?? 0) + points;
    const rWeek = (row.rating_week ?? 0) + points;
    await this.db.pool.query(
      `UPDATE player_tournament_stats SET
         quest_completions_week = $1,
         rating_social_total = $2,
         rating_social_week = $3,
         rating_total = $4,
         rating_week = $5,
         updated_at = $6
       WHERE user_id = $7`,
      [
        (row.quest_completions_week || 0) + 1,
        rSocialT,
        rSocialW,
        rTotal,
        rWeek,
        new Date(),
        userId,
      ]
    );
  }

  /** Top N players for a category; returns rank, userId, nickname, value */
  async getLeaderboard(
    category: TournamentCategory,
    limit: number = DEFAULT_TOP
  ): Promise<Array<{ rank: number; userId: number; nickname: string | null; value: number }>> {
    if (this.db.pool_ended) return [];
    const col = categoryColumn(category);
    if (!col) return [];
    const capped = Math.min(limit, 100);
    // col is whitelisted from TOURNAMENT_CATEGORY_COLUMN only — never user input
    const result = await this.db.pool.query(
      `SELECT s.user_id, s.${col}, u.nickname
       FROM player_tournament_stats s
       LEFT JOIN users u ON u.id = s.user_id
       ORDER BY s.${col} DESC
       LIMIT $1`,
      [capped]
    );
    return result.rows.map((r: Record<string, unknown>, i: number) => ({
      rank: i + 1,
      userId: Number(r.user_id),
      nickname: (r.nickname as string | null) ?? null,
      value: Number(r[col] ?? 0),
    }));
  }

  /** End of week: snapshot top 3 per category and award titles. Call at Monday 00:00 Moscow before traffic. */
  async finalizeWeek(): Promise<void> {
    if (this.db.pool_ended) return;
    const currentWeekStart = this.getWeekStartUTC();
    const previousWeekStart = new Date(currentWeekStart.getTime() - 7 * MS_PER_DAY);
    const categories = [
      "rating_total",
      "rating_week",
      "pve_total_kills",
      "pve_weekly_kills",
      "pve_best_streak",
      "pve_quests_week",
      "pvp_total_kills",
      "pvp_weekly_kills",
      "pvp_best_streak",
      "pvp_revenge_week",
    ] as TournamentCategory[];
    const awardedAt = new Date();
    for (const cat of categories) {
      const col = categoryColumn(cat);
      if (!col) continue;
      // col is whitelisted from TOURNAMENT_CATEGORY_COLUMN only — never user input
      const result = await this.db.pool.query(
        `SELECT s.user_id, s.${col}
         FROM player_tournament_stats s
         ORDER BY s.${col} DESC
         LIMIT $1`,
        [TOP_3]
      );
      for (let i = 0; i < result.rows.length; i++) {
        const r = result.rows[i] as Record<string, unknown>;
        const userId = Number(r.user_id);
        const value = Number(r[col] ?? 0);
        await this.db.pool.query(
          `INSERT INTO tournament_winners (week_start_utc, category, user_id, rank, value)
           VALUES ($1, $2, $3, $4, $5)`,
          [previousWeekStart, cat, userId, i + 1, value]
        );
        const titleKey = `tournament_${cat}_rank_${i + 1}`;
        await this.db.pool.query(
          `INSERT INTO user_titles (user_id, title_key, week_start_utc, awarded_at)
           VALUES ($1, $2, $3, $4)`,
          [userId, titleKey, previousWeekStart, awardedAt]
        );
      }
    }
  }
}
