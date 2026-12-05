import { Pool } from "pg";

interface DailyQuest {
  id: number;
  userId: number;
  sectorId: string;
  questType: string;
  killsRequired: number;
  killsCompleted: number;
  timeLimitMinutes: number;
  startedAt: Date;
  expiresAt: Date;
  completedAt: Date | null;
  failedAt: Date | null;
  rewardExp: number;
  rewardTokens: number;
  createdAt: Date;
  updatedAt: Date;
}

interface UserQuestCompletion {
  id: number;
  userId: number;
  sectorId: string;
  questType: string;
  completedAt: Date;
  rewardExp: number;
  rewardTokens: number;
  dailyQuestId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapDailyQuest(row: Record<string, any>): DailyQuest {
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
    createdAt: row.created_at ?? row.createdAt,
    updatedAt: row.updated_at ?? row.updatedAt,
  };
}

function mapUserQuestCompletion(row: Record<string, any>): UserQuestCompletion {
  return {
    id: row.id,
    userId: row.user_id,
    sectorId: row.sector_id,
    questType: row.quest_type,
    completedAt: row.completed_at,
    rewardExp: row.reward_exp,
    rewardTokens: row.reward_tokens,
    dailyQuestId: row.daily_quest_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Quest repository — all SQL for `daily_quests` and `user_quest_completions`.
 * Extracted from DbService (WS6D). Same SQL, same columns.
 */
export class QuestRepository {
  constructor(private readonly pool: Pool) {}

  async getDailyQuests(whereClause: Record<string, any> = {}): Promise<DailyQuest[]> {
    let query = "SELECT * FROM daily_quests";
    const values: unknown[] = [];
    let paramIndex = 1;
    const conditions: string[] = [];

    if (whereClause.userId !== undefined) {
      conditions.push(`user_id = $${paramIndex++}`);
      values.push(whereClause.userId);
    }
    if (whereClause.sectorId !== undefined) {
      conditions.push(`sector_id = $${paramIndex++}`);
      values.push(whereClause.sectorId);
    }
    if (whereClause.questType !== undefined) {
      conditions.push(`quest_type = $${paramIndex++}`);
      values.push(whereClause.questType);
    }
    if (whereClause.completedAt !== undefined) {
      conditions.push(
        `completed_at ${whereClause.completedAt === null ? "IS NULL" : "IS NOT NULL"}`
      );
    }
    if (whereClause.failedAt !== undefined) {
      conditions.push(
        `failed_at ${whereClause.failedAt === null ? "IS NULL" : "IS NOT NULL"}`
      );
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    const result = await this.pool.query(query, values);
    return result.rows.map(mapDailyQuest);
  }

  async createDailyQuest(
    questData: Omit<DailyQuest, "id" | "createdAt" | "updatedAt" | "expiresAt"> & {
      expiresAt?: Date;
    }
  ): Promise<DailyQuest> {
    const expiresAt =
      questData.expiresAt ??
      new Date(
        new Date(questData.startedAt).getTime() +
          questData.timeLimitMinutes * 60 * 1000
      );
    const now = new Date();
    // Legacy Sequelize left camelCase "createdAt"/"updatedAt" (NOT NULL, no default)
    // alongside snake_case created_at/updated_at — set both.
    const result = await this.pool.query(
      `INSERT INTO daily_quests
       (user_id, sector_id, quest_type, kills_required, kills_completed, time_limit_minutes,
        started_at, expires_at, completed_at, failed_at, reward_exp, reward_tokens,
        created_at, updated_at, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [
        questData.userId,
        questData.sectorId,
        questData.questType,
        questData.killsRequired,
        questData.killsCompleted,
        questData.timeLimitMinutes,
        questData.startedAt,
        expiresAt,
        questData.completedAt,
        questData.failedAt,
        questData.rewardExp,
        questData.rewardTokens,
        now, // created_at (timestamp)
        now, // updated_at (timestamp)
        now, // "createdAt" (timestamptz)
        now, // "updatedAt" (timestamptz)
      ]
    );
    return mapDailyQuest(result.rows[0]);
  }

  async updateDailyQuest(id: number, updates: Partial<DailyQuest>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.killsCompleted !== undefined) {
      fields.push(`kills_completed = $${paramIndex++}`);
      values.push(updates.killsCompleted);
    }
    if (updates.completedAt !== undefined) {
      fields.push(`completed_at = $${paramIndex++}`);
      values.push(updates.completedAt);
    }
    if (updates.failedAt !== undefined) {
      fields.push(`failed_at = $${paramIndex++}`);
      values.push(updates.failedAt);
    }
    if (updates.rewardExp !== undefined) {
      fields.push(`reward_exp = $${paramIndex++}`);
      values.push(updates.rewardExp);
    }
    if (updates.rewardTokens !== undefined) {
      fields.push(`reward_tokens = $${paramIndex++}`);
      values.push(updates.rewardTokens);
    }

    if (fields.length === 0) return;

    fields.push(`updated_at = $${paramIndex++}`);
    values.push(new Date());

    values.push(id);

    await this.pool.query(
      `UPDATE daily_quests SET ${fields.join(", ")} WHERE id = $${paramIndex}`,
      values
    );
  }

  async getDailyQuestById(id: number): Promise<DailyQuest | null> {
    const result = await this.pool.query(
      "SELECT * FROM daily_quests WHERE id = $1",
      [id]
    );
    return result.rows[0] ? mapDailyQuest(result.rows[0]) : null;
  }

  async updateDailyQuests(updates: Partial<DailyQuest>, whereClause: Record<string, any>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.completedAt !== undefined) {
      fields.push(`completed_at = $${paramIndex++}`);
      values.push(updates.completedAt);
    }
    if (updates.failedAt !== undefined) {
      fields.push(`failed_at = $${paramIndex++}`);
      values.push(updates.failedAt);
    }

    if (fields.length === 0) return;

    fields.push(`updated_at = $${paramIndex++}`);
    values.push(new Date());

    const conditions: string[] = [];

    if (whereClause.id !== undefined) {
      if (Array.isArray(whereClause.id)) {
        const placeholders = whereClause.id.map(() => `$${paramIndex++}`).join(",");
        conditions.push(`id IN (${placeholders})`);
        values.push(...whereClause.id);
      } else {
        conditions.push(`id = $${paramIndex++}`);
        values.push(whereClause.id);
      }
    }

    if (conditions.length === 0) return;

    const query = `UPDATE daily_quests SET ${fields.join(", ")} WHERE ${conditions.join(" AND ")}`;
    await this.pool.query(query, values);
  }

  async deleteDailyQuests(whereClause: Record<string, any>): Promise<void> {
    const conditions: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (whereClause.id !== undefined) {
      if (Array.isArray(whereClause.id)) {
        const placeholders = whereClause.id.map(() => `$${paramIndex++}`).join(",");
        conditions.push(`id IN (${placeholders})`);
        values.push(...whereClause.id);
      } else {
        conditions.push(`id = $${paramIndex++}`);
        values.push(whereClause.id);
      }
    }

    if (conditions.length === 0) return;

    const query = `DELETE FROM daily_quests WHERE ${conditions.join(" AND ")}`;
    await this.pool.query(query, values);
  }

  async createUserQuestCompletion(
    completionData: Omit<UserQuestCompletion, "id" | "createdAt" | "updatedAt">
  ): Promise<UserQuestCompletion> {
    const result = await this.pool.query(
      `INSERT INTO user_quest_completions
       (user_id, sector_id, quest_type, completed_at, reward_exp, reward_tokens, daily_quest_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        completionData.userId,
        completionData.sectorId,
        completionData.questType,
        completionData.completedAt,
        completionData.rewardExp,
        completionData.rewardTokens,
        completionData.dailyQuestId,
      ]
    );
    return mapUserQuestCompletion(result.rows[0]);
  }
}