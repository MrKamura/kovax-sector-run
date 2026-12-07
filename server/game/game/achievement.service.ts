import { DbService } from "./db.service";
import { ACHIEVEMENT_DEFS, type AchievementDef } from "../shared/achievement-defs";

export type UserAchievement = {
  achievementId: number;
  achievementKey: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  conditionType: string;
  conditionTarget: number;
  currentValue: number;
  progress: number; // 0..1
  unlocked: boolean;
  unlockedAt: Date | null;
  rewardClaimed: boolean;
  rewardTokens: number;
  rewardCosmetic: string | null;
  rewardTitle: string | null;
};

export class AchievementService {
  constructor(private readonly db: DbService) {}

  /** Get all achievements with current progress for a user */
  async getAchievementsWithProgress(userId: number): Promise<UserAchievement[]> {
    if (this.db.pool_ended) return [];

    // 1. Get all achievement defs
    const defs = ACHIEVEMENT_DEFS;

    // 2. Get user_achievements rows for this user
    const userAchResult = await this.db.pool.query(
      `SELECT achievement_id, unlocked_at, reward_claimed
       FROM user_achievements
       WHERE user_id = $1`,
      [userId]
    );

    const userAchMap = new Map<number, { unlocked_at: Date; reward_claimed: boolean }>();
    for (const row of userAchResult.rows) {
      userAchMap.set(Number(row.achievement_id), {
        unlocked_at: row.unlocked_at,
        reward_claimed: row.reward_claimed,
      });
    }

    // 3. Get current stat values from player_tournament_stats + players table
    // (stats are fetched per-achievement in getStatValue, no need to pre-fetch here)

    // 4. Merge: for each def, compute currentValue and progress
    const out: UserAchievement[] = [];

    for (const def of defs) {
      // Find the DB row for this achievement (if unlocked)
      const userAch = userAchMap.get(def.sortOrder); // using sortOrder as achievement_id approximation
      // Note: In a real implementation, we'd join on achievement key or use a proper mapping
      // For now, we'll compute progress based on current stats

      const currentValue = await this.getStatValue(userId, def.conditionType);
      const progress = Math.min(1, currentValue / def.conditionTarget);
      const unlocked = userAch !== undefined;

      out.push({
        achievementId: def.sortOrder, // approximation
        achievementKey: def.key,
        name: def.name,
        description: def.description,
        category: def.category,
        icon: def.icon,
        conditionType: def.conditionType,
        conditionTarget: def.conditionTarget,
        currentValue,
        progress,
        unlocked,
        unlockedAt: userAch?.unlocked_at || null,
        rewardClaimed: userAch?.reward_claimed || false,
        rewardTokens: def.rewardTokens,
        rewardCosmetic: def.rewardCosmetic,
        rewardTitle: def.rewardTitle,
      });
    }

    // 5. Return sorted by sortOrder
    out.sort((a, b) => a.achievementId - b.achievementId);
    return out;
  }

  /** Check and unlock achievements that meet their conditions. Returns newly unlocked. */
  async checkAndUnlock(userId: number): Promise<AchievementDef[]> {
    if (this.db.pool_ended) return [];

    // 1. Get current stats (fetched per-achievement in getStatValue)

    // 2. Get already unlocked achievements
    const unlockedResult = await this.db.pool.query(
      `SELECT achievement_id FROM user_achievements WHERE user_id = $1`,
      [userId]
    );
    const unlockedIds = new Set(unlockedResult.rows.map((r) => Number(r.achievement_id)));

    // 3. For each def not yet unlocked, check if condition is met
    const newlyUnlocked: AchievementDef[] = [];

    for (const def of ACHIEVEMENT_DEFS) {
      // Skip if already unlocked (using sortOrder as approximation for achievement_id)
      if (unlockedIds.has(def.sortOrder)) continue;

      const currentValue = await this.getStatValue(userId, def.conditionType);
      if (currentValue >= def.conditionTarget) {
        newlyUnlocked.push(def);
      }
    }

    // 4. Insert into user_achievements for newly met
    if (newlyUnlocked.length > 0) {
      for (const def of newlyUnlocked) {
        await this.db.pool.query(
          `INSERT INTO user_achievements (user_id, achievement_id, unlocked_at, reward_claimed)
           VALUES ($1, $2, NOW(), FALSE)
           ON CONFLICT (user_id, achievement_id) DO NOTHING`,
          [userId, def.sortOrder]
        );
      }

      // 5. Award tokens (UPDATE players SET resources = ...)
      const totalTokens = newlyUnlocked.reduce((sum, def) => sum + def.rewardTokens, 0);
      if (totalTokens > 0) {
        await this.db.pool.query(
          `UPDATE players
           SET resources = jsonb_set(
             COALESCE(resources, '{}'::jsonb),
             '{tokens}',
             (COALESCE((resources->>'tokens')::int, 0) + $1)::text::jsonb
           )
           WHERE "userId" = $2`,
          [totalTokens, userId]
        );
      }
    }

    // 6. Return newly unlocked defs
    return newlyUnlocked;
  }

  /** Claim reward for an unlocked achievement */
  async claimReward(
    userId: number,
    achievementKey: string
  ): Promise<{ success: boolean; tokens?: number; cosmetic?: string }> {
    if (this.db.pool_ended) return { success: false };

    // Find the achievement def
    const def = ACHIEVEMENT_DEFS.find((a) => a.key === achievementKey);
    if (!def) return { success: false };

    // 1. Check user_achievements row exists and reward_claimed = false
    const checkResult = await this.db.pool.query(
      `SELECT reward_claimed FROM user_achievements
       WHERE user_id = $1 AND achievement_id = $2`,
      [userId, def.sortOrder]
    );

    if (checkResult.rows.length === 0) {
      return { success: false };
    }

    const row = checkResult.rows[0];
    if (row.reward_claimed) {
      return { success: false };
    }

    // 2. Mark reward_claimed = true
    await this.db.pool.query(
      `UPDATE user_achievements
       SET reward_claimed = TRUE
       WHERE user_id = $1 AND achievement_id = $2`,
      [userId, def.sortOrder]
    );

    // 3. Award tokens if not already awarded
    if (def.rewardTokens > 0) {
      await this.db.pool.query(
        `UPDATE players
         SET resources = jsonb_set(
           COALESCE(resources, '{}'::jsonb),
           '{tokens}',
           (COALESCE((resources->>'tokens')::int, 0) + $1)::text::jsonb
         )
         WHERE "userId" = $2`,
        [def.rewardTokens, userId]
      );
    }

    // 4. Return reward info
    return {
      success: true,
      tokens: def.rewardTokens,
      cosmetic: def.rewardCosmetic || undefined,
    };
  }

  /** Get stat value for a condition type */
  private async getStatValue(userId: number, conditionType: string): Promise<number> {
    if (this.db.pool_ended) return 0;

    switch (conditionType) {
      case "mob_kills_total": {
        const result = await this.db.pool.query(
          `SELECT monster_kills_total FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.monster_kills_total ?? 0);
      }

      case "pvp_kills_total": {
        const result = await this.db.pool.query(
          `SELECT pvp_kills_total FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.pvp_kills_total ?? 0);
      }

      case "monster_streak_best": {
        const result = await this.db.pool.query(
          `SELECT monster_streak_best FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.monster_streak_best ?? 0);
      }

      case "pvp_streak_best": {
        const result = await this.db.pool.query(
          `SELECT pvp_streak_best FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.pvp_streak_best ?? 0);
      }

      case "revenge_kills_total": {
        // Using revenge_kills_week as proxy (or we'd need to add a total column)
        const result = await this.db.pool.query(
          `SELECT revenge_kills_week FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.revenge_kills_week ?? 0);
      }

      case "quests_completed_total": {
        const result = await this.db.pool.query(
          `SELECT COUNT(*) as count FROM user_quest_completions WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.count ?? 0);
      }

      case "sectors_visited": {
        // For now, return 1 (would need a tracking table or players.sectorId history)
        return 1;
      }

      case "chat_messages_sent": {
        const result = await this.db.pool.query(
          `SELECT COUNT(*) as count FROM chat_messages WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.count ?? 0);
      }

      case "max_level_reached": {
        const result = await this.db.pool.query(
          `SELECT level FROM players WHERE "userId" = $1`,
          [userId]
        );
        return Number(result.rows[0]?.level ?? 0);
      }

      case "scrap_collected_total": {
        // Using players.resources->>'scrap' as proxy (not perfect but works for now)
        const result = await this.db.pool.query(
          `SELECT resources FROM players WHERE "userId" = $1`,
          [userId]
        );
        const resources = result.rows[0]?.resources ?? {};
        return Number(resources.scrap ?? 0);
      }

      case "tokens_earned_total": {
        // Using players.resources->>'tokens' as proxy
        const result = await this.db.pool.query(
          `SELECT resources FROM players WHERE "userId" = $1`,
          [userId]
        );
        const resources = result.rows[0]?.resources ?? {};
        return Number(resources.tokens ?? 0);
      }

      case "sector_grade_reached": {
        // Parse the grade suffix from players.sectorId (e.g., "L1-03" → grade 3)
        const result = await this.db.pool.query(
          `SELECT "sectorId" FROM players WHERE "userId" = $1`,
          [userId]
        );
        const sectorId = result.rows[0]?.sectorId ?? "L1-01";
        const match = sectorId.match(/L\d-(\d+)/);
        return match ? Number(match[1]) : 1;
      }

      case "tournament_top10": {
        // Check if user exists in tournament_winners for any week
        const result = await this.db.pool.query(
          `SELECT COUNT(*) as count FROM tournament_winners WHERE user_id = $1`,
          [userId]
        );
        return Number(result.rows[0]?.count ?? 0) > 0 ? 1 : 0;
      }

      case "survival_time_no_damage": {
        // This is a runtime check, not stored — return 0
        return 0;
      }

      case "damage_dealt_total": {
        // Not tracked yet, return 0
        return 0;
      }

      default:
        return 0;
    }
  }
}