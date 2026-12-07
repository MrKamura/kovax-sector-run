import { DbService } from "./db.service";

export type LoginStreakInfo = {
  currentStreak: number;
  bestStreak: number;
  lastLoginDate: string | null; // YYYY-MM-DD in Moscow time
  freezeCount: number;
  totalDays: number;
  todayReward: LoginReward | null;
  canClaimToday: boolean;
};

export type LoginReward = {
  day: number;
  tokens: number;
  scrap: number;
  chest: boolean;
};

const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 7-day reward cycle */
const LOGIN_REWARDS: LoginReward[] = [
  { day: 1, tokens: 50, scrap: 0, chest: false },
  { day: 2, tokens: 75, scrap: 0, chest: false },
  { day: 3, tokens: 100, scrap: 10, chest: false },
  { day: 4, tokens: 125, scrap: 0, chest: false },
  { day: 5, tokens: 150, scrap: 20, chest: false },
  { day: 6, tokens: 175, scrap: 0, chest: false },
  { day: 7, tokens: 200, scrap: 0, chest: true },
];

export class LoginStreakService {
  constructor(private readonly db: DbService) {}

  /** Get Moscow date string YYYY-MM-DD */
  private getMoscowDate(): string {
    const now = new Date();
    const msk = new Date(now.getTime() + MOSCOW_OFFSET_MS);
    return msk.toISOString().split("T")[0];
  }

  /** Get yesterday's Moscow date */
  private getMoscowYesterday(): string {
    const now = new Date();
    const yesterday = new Date(now.getTime() - MS_PER_DAY + MOSCOW_OFFSET_MS);
    return yesterday.toISOString().split("T")[0];
  }

  /** Check if user logged in yesterday (consecutive) */
  private isConsecutive(lastDate: string | null): boolean {
    if (!lastDate) return false;
    const yesterday = this.getMoscowYesterday();
    return lastDate === yesterday;
  }

  /** Get streak info for a user */
  async getStreakInfo(userId: number): Promise<LoginStreakInfo> {
    if (this.db.pool_ended) {
      return {
        currentStreak: 0,
        bestStreak: 0,
        lastLoginDate: null,
        freezeCount: 0,
        totalDays: 0,
        todayReward: null,
        canClaimToday: false,
      };
    }

    // 1. Get or create user_login_streaks row
    let row = await this.db.pool.query(
      `SELECT * FROM user_login_streaks WHERE user_id = $1`,
      [userId]
    );

    if (row.rows.length === 0) {
      const inserted = await this.db.pool.query(
        `INSERT INTO user_login_streaks (user_id, current_streak, best_streak, last_login_date, freeze_count, total_days)
         VALUES ($1, 0, 0, NULL, 0, 0)
         RETURNING *`,
        [userId]
      );
      row = inserted;
    }

    const streak = row.rows[0];
    const currentStreak = Number(streak.current_streak ?? 0);
    const bestStreak = Number(streak.best_streak ?? 0);
    const lastLoginDate = streak.last_login_date || null;
    const freezeCount = Number(streak.freeze_count ?? 0);
    const totalDays = Number(streak.total_days ?? 0);

    // 2. Calculate today's reward based on current_streak
    const today = this.getMoscowDate();
    const canClaimToday = lastLoginDate !== today;
    const todayReward = canClaimToday ? this.getRewardForDay(currentStreak + 1) : null;

    // 3. Return info
    return {
      currentStreak,
      bestStreak,
      lastLoginDate,
      freezeCount,
      totalDays,
      todayReward,
      canClaimToday,
    };
  }

  /** Process login: update streak, award reward. Call on WS connect or REST login. */
  async processLogin(userId: number): Promise<{ reward: LoginReward | null; streak: number }> {
    if (this.db.pool_ended) return { reward: null, streak: 0 };

    // 1. Get current streak row
    const result = await this.db.pool.query(
      `SELECT * FROM user_login_streaks WHERE user_id = $1`,
      [userId]
    );

    let streak: { current_streak: number; best_streak: number; last_login_date: string | null; freeze_count: number; total_days: number };
    if (result.rows.length === 0) {
      const inserted = await this.db.pool.query(
        `INSERT INTO user_login_streaks (user_id, current_streak, best_streak, last_login_date, freeze_count, total_days)
         VALUES ($1, 0, 0, NULL, 0, 0)
         RETURNING *`,
        [userId]
      );
      const row = inserted.rows[0];
      streak = {
        current_streak: Number(row.current_streak ?? 0),
        best_streak: Number(row.best_streak ?? 0),
        last_login_date: row.last_login_date || null,
        freeze_count: Number(row.freeze_count ?? 0),
        total_days: Number(row.total_days ?? 0),
      };
    } else {
      const row = result.rows[0];
      streak = {
        current_streak: Number(row.current_streak ?? 0),
        best_streak: Number(row.best_streak ?? 0),
        last_login_date: row.last_login_date || null,
        freeze_count: Number(row.freeze_count ?? 0),
        total_days: Number(row.total_days ?? 0),
      };
    }

    // 2. Get today's Moscow date
    const today = this.getMoscowDate();
    const lastLoginDate = streak.last_login_date;

    // 3. If last_login_date === today → already claimed, return null reward
    if (lastLoginDate === today) {
      return { reward: null, streak: streak.current_streak };
    }

    // 4. If last_login_date === yesterday → increment streak
    // 5. If last_login_date is older → reset streak to 1 (or use freeze if available)
    let newStreak: number;
    if (this.isConsecutive(lastLoginDate)) {
      newStreak = streak.current_streak + 1;
    } else {
      newStreak = 1;
    }

    const newBestStreak = Math.max(streak.best_streak, newStreak);
    const newTotalDays = streak.total_days + 1;

    // 6. Update row: current_streak, best_streak, last_login_date, total_days
    await this.db.pool.query(
      `UPDATE user_login_streaks
       SET current_streak = $1,
           best_streak = $2,
           last_login_date = $3,
           total_days = $4
       WHERE user_id = $5`,
      [newStreak, newBestStreak, today, newTotalDays, userId]
    );

    // 7. Award reward (tokens + scrap) to players.resources
    const reward = this.getRewardForDay(newStreak);
    if (reward.tokens > 0 || reward.scrap > 0) {
      await this.db.pool.query(
        `UPDATE players
         SET resources = jsonb_set(
           jsonb_set(
             COALESCE(resources, '{}'::jsonb),
             '{tokens}',
             (COALESCE((resources->>'tokens')::int, 0) + $1)::text::jsonb
           ),
           '{scrap}',
           (COALESCE((resources->>'scrap')::int, 0) + $2)::text::jsonb
         )
         WHERE "userId" = $3`,
        [reward.tokens, reward.scrap, userId]
      );
    }

    // 8. Return reward info
    return { reward, streak: newStreak };
  }

  /** Freeze streak (use a freeze token) */
  async freezeStreak(userId: number): Promise<{ success: boolean; message?: string }> {
    if (this.db.pool_ended) return { success: false, message: "Database unavailable" };

    // Check if user has enough tokens
    const playerResult = await this.db.pool.query(
      `SELECT resources FROM players WHERE "userId" = $1`,
      [userId]
    );

    if (playerResult.rows.length === 0) {
      return { success: false, message: "Player not found" };
    }

    const resources = playerResult.rows[0].resources ?? {};
    const tokens = Number(resources.tokens ?? 0);

    if (tokens < 100) {
      return { success: false, message: "Not enough tokens (need 100)" };
    }

    // Deduct 100 tokens, increment freeze_count, set last_login_date to yesterday
    const yesterday = this.getMoscowYesterday();

    await this.db.pool.query(
      `UPDATE players
       SET resources = jsonb_set(
         COALESCE(resources, '{}'::jsonb),
         '{tokens}',
         (COALESCE((resources->>'tokens')::int, 0) - 100)::text::jsonb
       )
       WHERE "userId" = $1`,
      [userId]
    );

    await this.db.pool.query(
      `UPDATE user_login_streaks
       SET freeze_count = freeze_count + 1,
           last_login_date = $1
       WHERE user_id = $2`,
      [yesterday, userId]
    );

    return { success: true };
  }

  /** Get reward for a specific streak day (1-7, cycles) */
  private getRewardForDay(day: number): LoginReward {
    return LOGIN_REWARDS[(day - 1) % 7];
  }
}