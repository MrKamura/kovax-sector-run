import { Pool } from "pg";
export type { ChatMessage } from "./types";
import type { ChatMessage } from "./types";
import { PlayerRepository } from "./player-repository";
import { QuestRepository } from "./quest-repository";

/**
 * Column naming (legacy Sequelize mix — must match live Postgres):
 * - users / sessions / players: camelCase → quote identifiers ("userId", "expiresAt")
 * - daily_quests / user_quest_completions / chat_messages: snake_case
 */

export interface ResolvedUser {
  id: number;
  nickname: string | null;
  shipChoice: string | null;
  isAdmin?: boolean;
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
  isAdmin?: boolean;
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
  /** Keeper visual evolution appearance (JSONB). */
  appearance?: any;
  createdAt: Date;
  updatedAt: Date;
}

export class DbService {
  pool: Pool;
  private poolEnded: boolean = false;
  readonly players: PlayerRepository;
  readonly quests: QuestRepository;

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
    this.players = new PlayerRepository(this.pool);
    this.quests = new QuestRepository(this.pool);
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
        `SELECT id, nickname, "shipChoice", "isAdmin" FROM users WHERE id = $1`,
        [userId]
      );

      if (userResult.rows.length === 0) return null;

      const user = userResult.rows[0];
      return {
        id: user.id,
        nickname: user.nickname ?? null,
        shipChoice: user.shipChoice ?? null,
        isAdmin: user.isAdmin ?? false,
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

  // ---- Player methods (delegated to PlayerRepository) ----

  async getPlayerByUserId(userId: number, _attributes: string[] = []): Promise<Player | null> {
    if (this.pool_ended) return null;
    return this.players.getPlayerByUserId(userId, _attributes);
  }

  async createPlayer(
    playerData: Omit<Player, "id" | "createdAt" | "updatedAt">
  ): Promise<Player> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    return this.players.createPlayer(playerData);
  }

  async updatePlayer(userId: number, updates: Partial<Player>): Promise<void> {
    if (this.pool_ended) return;
    return this.players.updatePlayer(userId, updates);
  }

  async savePlayer(player: Player): Promise<void> {
    return this.players.savePlayer(player);
  }

  // ---- Quest methods (delegated to QuestRepository) ----

  async getDailyQuests(whereClause: Record<string, any> = {}): Promise<any[]> {
    if (this.pool_ended) return [];
    return this.quests.getDailyQuests(whereClause);
  }

  async createDailyQuest(
    questData: any
  ): Promise<any> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    return this.quests.createDailyQuest(questData);
  }

  async updateDailyQuest(id: number, updates: any): Promise<void> {
    if (this.pool_ended) return;
    return this.quests.updateDailyQuest(id, updates);
  }

  async getDailyQuestById(id: number): Promise<any | null> {
    return this.quests.getDailyQuestById(id);
  }

  async updateDailyQuests(updates: any, whereClause: Record<string, any>): Promise<void> {
    if (this.pool_ended) return;
    return this.quests.updateDailyQuests(updates, whereClause);
  }

  async deleteDailyQuests(whereClause: Record<string, any>): Promise<void> {
    if (this.pool_ended) return;
    return this.quests.deleteDailyQuests(whereClause);
  }

  async createUserQuestCompletion(
    completionData: any
  ): Promise<any> {
    if (this.pool_ended) throw new Error("Database pool has ended");
    return this.quests.createUserQuestCompletion(completionData);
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
