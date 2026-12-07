import { DbService } from "./db.service";

export type OfflineProgress = {
  hoursOffline: number;
  scrapEarned: number;
  tokensEarned: number;
  isStale: boolean; // true if server was unreachable (no connection for > 1 min)
  message: string; // Russian message to show user
};

const MAX_OFFLINE_HOURS = 12;
const SCRAP_PER_HOUR_PER_LEVEL = 5;
const TOKENS_PER_HOUR_PER_LEVEL = 2;

export class OfflineProgressService {
  constructor(private readonly db: DbService) {}

  /** Calculate and award offline progress. Call on WS connect. */
  async calculateAndAward(userId: number): Promise<OfflineProgress | null> {
    if (this.db.pool_ended) return null;

    // 1. Get player's last_offline_progress_at and level
    const playerResult = await this.db.pool.query(
      `SELECT level, last_offline_progress_at FROM players WHERE "userId" = $1`,
      [userId]
    );

    if (playerResult.rows.length === 0) return null;

    const player = playerResult.rows[0];
    const level = Number(player.level ?? 1);
    const lastProgressAt = player.last_offline_progress_at
      ? new Date(player.last_offline_progress_at)
      : null;

    const now = new Date();
    const hoursOffline = lastProgressAt
      ? (now.getTime() - lastProgressAt.getTime()) / (1000 * 60 * 60)
      : 0;

    // 2. Calculate hours offline (capped at 12)
    const cappedHours = Math.min(hoursOffline, MAX_OFFLINE_HOURS);

    // 3. If < 1 hour → return null
    if (cappedHours < 1) return null;

    // 4. Calculate scrap and tokens
    const scrapEarned = Math.floor(cappedHours * SCRAP_PER_HOUR_PER_LEVEL * level);
    const tokensEarned = Math.floor(cappedHours * TOKENS_PER_HOUR_PER_LEVEL * level);

    // 5. Update players.resources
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
           ),
           last_offline_progress_at = $3
       WHERE "userId" = $4`,
      [tokensEarned, scrapEarned, now, userId]
    );

    // 6. Update last_offline_progress_at to now (already done above)

    // 7. Return progress info
    const isStale = hoursOffline > (1 / 60); // > 1 minute
    const message = isStale
      ? `⚠ Нет соединения с сервером. Прогресс на момент последнего подключения: ${Math.floor(cappedHours)} ч. → ${scrapEarned} скрапа, ${tokensEarned} токенов`
      : `Пока тебя не было (${Math.floor(cappedHours)} ч.), киперы собрали ${scrapEarned} скрапа и ${tokensEarned} токенов`;

    return {
      hoursOffline: Math.floor(cappedHours),
      scrapEarned,
      tokensEarned,
      isStale,
      message,
    };
  }

  /** Calculate offline progress without awarding (for preview) */
  async calculatePreview(userId: number): Promise<OfflineProgress | null> {
    if (this.db.pool_ended) return null;

    // 1. Get player's last_offline_progress_at and level
    const playerResult = await this.db.pool.query(
      `SELECT level, last_offline_progress_at FROM players WHERE "userId" = $1`,
      [userId]
    );

    if (playerResult.rows.length === 0) return null;

    const player = playerResult.rows[0];
    const level = Number(player.level ?? 1);
    const lastProgressAt = player.last_offline_progress_at
      ? new Date(player.last_offline_progress_at)
      : null;

    const now = new Date();
    const hoursOffline = lastProgressAt
      ? (now.getTime() - lastProgressAt.getTime()) / (1000 * 60 * 60)
      : 0;

    // 2. Calculate hours offline (capped at 12)
    const cappedHours = Math.min(hoursOffline, MAX_OFFLINE_HOURS);

    // 3. If < 1 hour → return null
    if (cappedHours < 1) return null;

    // 4. Calculate scrap and tokens
    const scrapEarned = Math.floor(cappedHours * SCRAP_PER_HOUR_PER_LEVEL * level);
    const tokensEarned = Math.floor(cappedHours * TOKENS_PER_HOUR_PER_LEVEL * level);

    // 7. Return progress info (no DB update)
    const isStale = hoursOffline > (1 / 60); // > 1 minute
    const message = isStale
      ? `⚠ Нет соединения с сервером. Прогресс на момент последнего подключения: ${Math.floor(cappedHours)} ч. → ${scrapEarned} скрапа, ${tokensEarned} токенов`
      : `Пока тебя не было (${Math.floor(cappedHours)} ч.), киперы собрали ${scrapEarned} скрапа и ${tokensEarned} токенов`;

    return {
      hoursOffline: Math.floor(cappedHours),
      scrapEarned,
      tokensEarned,
      isStale,
      message,
    };
  }
}