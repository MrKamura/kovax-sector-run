import { Pool } from "pg";
import { Player } from "./db.service";

/**
 * Player repository — all SQL for the `players` table.
 * Extracted from DbService (WS6D). Same SQL, same columns.
 */
export class PlayerRepository {
  constructor(private readonly pool: Pool) {}

  async getPlayerByUserId(userId: number, _attributes: string[] = []): Promise<Player | null> {
    const result = await this.pool.query(
      `SELECT * FROM players WHERE "userId" = $1`,
      [userId]
    );
    return (result.rows[0] as Player) || null;
  }

  async createPlayer(
    playerData: Omit<Player, "id" | "createdAt" | "updatedAt">
  ): Promise<Player> {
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
    if (updates.appearance !== undefined) set(`appearance`, updates.appearance, true);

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
}