import { Pool } from "pg";
export type { ChatMessage } from "./types";
import type { ChatMessage } from "./types";

/**
 * Column naming (legacy Sequelize mix — must match live Postgres):
 * - users / sessions / players: camelCase → quote identifiers ("userId", "expiresAt")
 * - daily_quests / user_quest_completions / chat_messages: snake_case
 */

export interface ResolvedUser {
  id: number;
  nickname: string | null;
  shipChoice: string | null;
}

interface Sector {
  id: number;
  name: string;
  level: number;
  createdAt?: Date;
  updatedAt?: Date;
  [key: string]: any;
}

export interface User {
  id: number;
  email: string;
  passwordHash: string;
  nickname: string | null;
  shipChoice: string | null;
  musicVolume: number;
  sfxVolume: number;
  chatPositionX: number | null;
  chatPositionY: number | null;
  chatWidth: number | null;
  chatHeight: number | null;
  chatOpacity: number | null;
  createdAt: Date;
  updatedAt: Date;
}

interface Session {
  id: number;
  userId: number;
  token: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Player {
  id: number;
  userId: number | null;
  name: string;
  level: number;
  exp: number;
  expToNext: number;
  damage: number;
  health: number;
  maxHealth: number;
  lastHealthAt: Date | null;
  posX: number | null;
  posY: number | null;
  rotation: number | null;
  sectorId: string | null;
  lastPositionAt: Date | null;
  lastCollectedAt: Date | null;
  shelterLevel: number;
  resources: Record<string, number>;
  weapons: Array<{ id: string; name: string; power: number }>;
  blueprints: string[];
  cosmetics: string[];
  skills: string[];
  monsterProgress: Record<string, any>;
  mutations: {
    purchasedSkills: string[];
    skillLevels: Record<string, number>;
    upgradeInProgress: { skillId: string; endsAt: number } | null;
  };
  /** Phase 3 keeper evolution skill-use counters. */
  playstyle?: {
    healUses?: number;
    shieldUses?: number;
    furyUses?: number;
    warpUses?: number;
    gravityUses?: number;
    hasteUses?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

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

export class DbService {
  pool: Pool;
  private poolEnded: boolean = false;

  get pool_ended(): boolean {
    return this.poolEnded;
  }

  constructor() {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is required.");
    }
    this.pool = new Pool({
      connectionString: url,
    });
  }

  async close(): Promise<void> {
    if (this.poolEnded) {
      return;
    }
    this.poolEnded = true;
    await this.pool.end();
  }

  parseCookies(cookieHeader = ""): Record<string, string> {
    const pairs = cookieHeader.split(";").map((v) => v.trim());
    const out: Record<string, string> = {};
    for (const pair of pairs) {
      if (!pair) continue;
      const idx = pair.indexOf("=");
      if (idx === -1) continue;
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      out[key] = decodeURIComponent(val);
    }
    return out;
  }

  async resolveUser(sessionToken: string | undefined): Promise<ResolvedUser | null> {
    if (!sessionToken) return null;
    try {
      if (this.pool_ended) return null;
      const sessionResult = await this.pool.query(
        `SELECT "userId" FROM sessions
         WHERE token = $1 AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`,
        [sessionToken]
      );

      if (sessionResult.rows.length === 0) return null;

      const userId = sessionResult.rows[0].userId;

      if (this.pool_ended) return null;
      const userResult = await this.pool.query(
        `SELECT id, nickname, "shipChoice" FROM users WHERE id = $1`,
        [userId]
      );

      if (userResult.rows.length === 0) return null;

      const user = userResult.rows[0];
      return {
        id: user.id,
        nickname: user.nickname ?? null,
        shipChoice: user.shipChoice ?? null,
      };
    } catch (err) {
      console.error("Auth error:", err);
      return null;
    }
  }

  async getSectors(): Promise<Sector[]> {
    if (this.pool_ended) return [];
    const result = await this.pool.query(
      "SELECT * FROM sectors ORDER BY id ASC"
    );
    return result.rows;
  }

  async getUserById(userId: number): Promise<User | null> {
    if (this.pool_ended) return null;
    const result = await this.pool.query(
      "SELECT * FROM users WHERE id = $1",
      [userId]
    );
    return result.rows[0] || null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    if (this.pool_ended) return null;
    const result = await this.pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );
    return result.rows[0] || null;
  }

  async getSessionByToken(token: string): Promise<Session | null> {
    try {
      if (this.pool_ended) return null;
      const result = await this.pool.query(
        `SELECT * FROM sessions
         WHERE token = $1 AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`,
        [token]
      );
      return result.rows[0] || null;
    } catch (err) {
      console.error("Error getting session:", err);
      return null;
    }
  }

  async createUser(userData: Omit<User, "id" | "createdAt" | "updatedAt">): Promise<User> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    const now = new Date();
    const result = await this.pool.query(
      `INSERT INTO users (
         email, "passwordHash", nickname, "shipChoice",
         "musicVolume", "sfxVolume",
         "chatPositionX", "chatPositionY", "chatWidth", "chatHeight", "chatOpacity",
         "createdAt", "updatedAt"
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        userData.email,
        userData.passwordHash,
        userData.nickname,
        userData.shipChoice,
        userData.musicVolume,
        userData.sfxVolume,
        userData.chatPositionX,
        userData.chatPositionY,
        userData.chatWidth,
        userData.chatHeight,
        userData.chatOpacity,
        now,
        now,
      ]
    );
    return result.rows[0];
  }

  async createSession(sessionData: Omit<Session, "id" | "createdAt" | "updatedAt">): Promise<Session> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    const now = new Date();
    const result = await this.pool.query(
      `INSERT INTO sessions ("userId", token, "expiresAt", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [sessionData.userId, sessionData.token, sessionData.expiresAt, now, now]
    );
    return result.rows[0];
  }

  async getPlayerByUserId(userId: number, _attributes: string[] = []): Promise<Player | null> {
    if (this.pool_ended) return null;
    const result = await this.pool.query(
      `SELECT * FROM players WHERE "userId" = $1`,
      [userId]
    );
    return (result.rows[0] as Player) || null;
  }

  async createPlayer(
    playerData: Omit<Player, "id" | "createdAt" | "updatedAt">
  ): Promise<Player> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    const now = new Date();
    const result = await this.pool.query(
      `INSERT INTO players (
         "userId", name, resources, "shelterLevel", weapons, blueprints, cosmetics,
         "lastCollectedAt", health, "maxHealth", "lastHealthAt",
         "posX", "posY", rotation, "lastPositionAt",
         level, exp, "expToNext", damage, skills, "monsterProgress", "sectorId", mutations,
         "createdAt", "updatedAt"
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25
       ) RETURNING *`,
      [
        playerData.userId,
        playerData.name,
        JSON.stringify(playerData.resources ?? {}),
        playerData.shelterLevel ?? 1,
        JSON.stringify(playerData.weapons ?? []),
        JSON.stringify(playerData.blueprints ?? []),
        JSON.stringify(playerData.cosmetics ?? []),
        playerData.lastCollectedAt ?? null,
        playerData.health ?? 100,
        playerData.maxHealth ?? 100,
        playerData.lastHealthAt ?? null,
        playerData.posX ?? 0,
        playerData.posY ?? 0,
        playerData.rotation ?? 0,
        playerData.lastPositionAt ?? null,
        playerData.level ?? 1,
        playerData.exp ?? 0,
        playerData.expToNext ?? 100,
        playerData.damage ?? 18,
        JSON.stringify(playerData.skills ?? []),
        JSON.stringify(playerData.monsterProgress ?? {}),
        playerData.sectorId ?? null,
        JSON.stringify(
          playerData.mutations ?? {
            purchasedSkills: [],
            skillLevels: {},
            upgradeInProgress: null,
          }
        ),
        now,
        now,
      ]
    );
    return result.rows[0] as Player;
  }

  async updatePlayer(userId: number, updates: Partial<Player>): Promise<void> {
    if (this.pool_ended) return;
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    const set = (col: string, value: unknown, json = false) => {
      fields.push(`${col} = $${paramIndex++}`);
      values.push(json ? JSON.stringify(value) : value);
    };

    if (updates.name !== undefined) set(`name`, updates.name);
    if (updates.level !== undefined) set(`level`, updates.level);
    if (updates.exp !== undefined) set(`exp`, updates.exp);
    if (updates.expToNext !== undefined) set(`"expToNext"`, updates.expToNext);
    if (updates.damage !== undefined) set(`damage`, updates.damage);
    if (updates.health !== undefined) set(`health`, updates.health);
    if (updates.maxHealth !== undefined) set(`"maxHealth"`, updates.maxHealth);
    if (updates.lastHealthAt !== undefined) set(`"lastHealthAt"`, updates.lastHealthAt);
    if (updates.posX !== undefined) set(`"posX"`, updates.posX);
    if (updates.posY !== undefined) set(`"posY"`, updates.posY);
    if (updates.rotation !== undefined) set(`rotation`, updates.rotation);
    if (updates.sectorId !== undefined) set(`"sectorId"`, updates.sectorId);
    if (updates.lastPositionAt !== undefined) set(`"lastPositionAt"`, updates.lastPositionAt);
    if (updates.lastCollectedAt !== undefined) set(`"lastCollectedAt"`, updates.lastCollectedAt);
    if (updates.shelterLevel !== undefined) set(`"shelterLevel"`, updates.shelterLevel);
    if (updates.resources !== undefined) set(`resources`, updates.resources, true);
    if (updates.weapons !== undefined) set(`weapons`, updates.weapons, true);
    if (updates.blueprints !== undefined) set(`blueprints`, updates.blueprints, true);
    if (updates.cosmetics !== undefined) set(`cosmetics`, updates.cosmetics, true);
    if (updates.skills !== undefined) set(`skills`, updates.skills, true);
    if (updates.monsterProgress !== undefined) set(`"monsterProgress"`, updates.monsterProgress, true);
    if (updates.mutations !== undefined) set(`mutations`, updates.mutations, true);
    if (updates.playstyle !== undefined) set(`playstyle`, updates.playstyle, true);

    if (fields.length === 0) return;

    set(`"updatedAt"`, new Date());
    values.push(userId);

    await this.pool.query(
      `UPDATE players SET ${fields.join(", ")} WHERE "userId" = $${paramIndex}`,
      values
    );
  }

  /** Persist a full player row by userId (for REST mutate-then-save flows). */
  async savePlayer(player: Player): Promise<void> {
    if (player.userId == null) throw new Error("savePlayer: userId required");
    await this.updatePlayer(player.userId, {
      name: player.name,
      level: player.level,
      exp: player.exp,
      expToNext: player.expToNext,
      damage: player.damage,
      health: player.health,
      maxHealth: player.maxHealth,
      lastHealthAt: player.lastHealthAt,
      posX: player.posX,
      posY: player.posY,
      rotation: player.rotation,
      sectorId: player.sectorId,
      lastPositionAt: player.lastPositionAt,
      lastCollectedAt: player.lastCollectedAt,
      shelterLevel: player.shelterLevel,
      resources: player.resources,
      weapons: player.weapons,
      blueprints: player.blueprints,
      cosmetics: player.cosmetics,
      skills: player.skills,
      monsterProgress: player.monsterProgress,
      mutations: player.mutations,
    });
  }

  async getDailyQuests(whereClause: Record<string, any> = {}): Promise<DailyQuest[]> {
    if (this.pool_ended) return [];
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
    if (this.pool_ended) throw new Error("Database pool has ended");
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
    if (this.pool_ended) return;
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
    if (this.pool_ended) return;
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
    if (this.pool_ended) return;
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
    if (this.pool_ended) throw new Error("Database pool has ended");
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

  async updateUser(userId: number, updates: Partial<User>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.email !== undefined) {
      fields.push(`email = $${paramIndex++}`);
      values.push(updates.email);
    }
    if (updates.passwordHash !== undefined) {
      fields.push(`"passwordHash" = $${paramIndex++}`);
      values.push(updates.passwordHash);
    }
    if (updates.nickname !== undefined) {
      fields.push(`nickname = $${paramIndex++}`);
      values.push(updates.nickname);
    }
    if (updates.shipChoice !== undefined) {
      fields.push(`"shipChoice" = $${paramIndex++}`);
      values.push(updates.shipChoice);
    }
    if (updates.musicVolume !== undefined) {
      fields.push(`"musicVolume" = $${paramIndex++}`);
      values.push(updates.musicVolume);
    }
    if (updates.sfxVolume !== undefined) {
      fields.push(`"sfxVolume" = $${paramIndex++}`);
      values.push(updates.sfxVolume);
    }
    if (updates.chatPositionX !== undefined) {
      fields.push(`"chatPositionX" = $${paramIndex++}`);
      values.push(updates.chatPositionX);
    }
    if (updates.chatPositionY !== undefined) {
      fields.push(`"chatPositionY" = $${paramIndex++}`);
      values.push(updates.chatPositionY);
    }
    if (updates.chatWidth !== undefined) {
      fields.push(`"chatWidth" = $${paramIndex++}`);
      values.push(updates.chatWidth);
    }
    if (updates.chatHeight !== undefined) {
      fields.push(`"chatHeight" = $${paramIndex++}`);
      values.push(updates.chatHeight);
    }
    if (updates.chatOpacity !== undefined) {
      fields.push(`"chatOpacity" = $${paramIndex++}`);
      values.push(updates.chatOpacity);
    }

    if (fields.length === 0) return;

    fields.push(`"updatedAt" = $${paramIndex++}`);
    values.push(new Date());

    values.push(userId);

    await this.pool.query(
      `UPDATE users SET ${fields.join(", ")} WHERE id = $${paramIndex}`,
      values
    );
  }

  async updateSession(token: string, updates: Partial<Session>): Promise<void> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (updates.userId !== undefined) {
      fields.push(`"userId" = $${paramIndex++}`);
      values.push(updates.userId);
    }
    if (updates.expiresAt !== undefined) {
      fields.push(`"expiresAt" = $${paramIndex++}`);
      values.push(updates.expiresAt);
    }

    if (fields.length === 0) return;

    fields.push(`"updatedAt" = $${paramIndex++}`);
    values.push(new Date());

    values.push(token);

    await this.pool.query(
      `UPDATE sessions SET ${fields.join(", ")} WHERE token = $${paramIndex}`,
      values
    );
  }
}
