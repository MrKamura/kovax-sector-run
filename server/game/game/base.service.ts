import { DbService } from "./db.service";
import {
  BASE_MODULES,
  type BaseModuleDef,
  getModuleUpgradeCost,
  getModuleUpgradeTime,
  getModuleEffect,
  isModuleUnlocked,
  getUnlockedModules,
} from "../shared/base-defs";

export type BaseInfo = {
  level: number;
  experience: number;
  modules: BaseModuleState[];
  unlockedModules: BaseModuleDef[];
  totalEffects: Record<string, number>;
};

export type BaseModuleState = {
  key: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  level: number;
  maxLevel: number;
  unlockLevel: number;
  unlocked: boolean;
  upgradeCost: number | null;
  upgradeResource: string | null;
  upgradeTimeMs: number | null;
  upgradeEndsAt: Date | null;
  effect: Record<string, number>;
};

export class BaseService {
  constructor(private readonly db: DbService) {}

  /** Get or create user base */
  async getOrCreateBase(userId: number): Promise<{ level: number; experience: number }> {
    const result = await this.db.pool.query(
      `INSERT INTO user_bases (user_id, level)
       VALUES ($1, 1)
       ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
       RETURNING level, experience`,
      [userId]
    );
    return result.rows[0];
  }

  /** Get full base info for a user */
  async getBaseInfo(userId: number): Promise<BaseInfo> {
    const base = await this.getOrCreateBase(userId);

    // Get all module levels for this user
    const moduleResult = await this.db.pool.query(
      `SELECT module_id, level, upgrade_started_at, upgrade_ends_at
       FROM user_base_modules
       WHERE user_id = $1`,
      [userId]
    );

    const moduleLevels = new Map<number, { level: number; upgradeEndsAt: Date | null }>();
    for (const row of moduleResult.rows) {
      moduleLevels.set(row.module_id, {
        level: row.level,
        upgradeEndsAt: row.upgrade_ends_at,
      });
    }

    // Build module states
    const modules: BaseModuleState[] = BASE_MODULES.map((def) => {
      const state = moduleLevels.get(def.key ? BASE_MODULES.findIndex(m => m.key === def.key) + 1 : 0);
      const level = state?.level ?? 0;
      const unlocked = isModuleUnlocked(def, base.level);
      const canUpgrade = unlocked && level < def.maxLevel;

      return {
        key: def.key,
        name: def.name,
        description: def.description,
        icon: def.icon,
        category: def.category,
        level,
        maxLevel: def.maxLevel,
        unlockLevel: def.unlockLevel,
        unlocked,
        upgradeCost: canUpgrade ? getModuleUpgradeCost(def, level) : null,
        upgradeResource: canUpgrade ? def.baseUpgradeResource : null,
        upgradeTimeMs: canUpgrade ? getModuleUpgradeTime(def, level) : null,
        upgradeEndsAt: state?.upgradeEndsAt ?? null,
        effect: getModuleEffect(def, level),
      };
    });

    // Calculate total effects
    const totalEffects: Record<string, number> = {};
    for (const def of BASE_MODULES) {
      const state = moduleLevels.get(BASE_MODULES.findIndex(m => m.key === def.key) + 1);
      const level = state?.level ?? 0;
      if (level > 0) {
        const effect = getModuleEffect(def, level);
        for (const [key, value] of Object.entries(effect)) {
          totalEffects[key] = (totalEffects[key] ?? 0) + value;
        }
      }
    }

    return {
      level: base.level,
      experience: base.experience,
      modules,
      unlockedModules: getUnlockedModules(base.level),
      totalEffects,
    };
  }

  /** Upgrade base level */
  async upgradeBase(userId: number): Promise<{ success: boolean; level?: number; error?: string }> {
    const base = await this.getOrCreateBase(userId);
    const cost = Math.round(100 * Math.pow(1.5, base.level));

    // Check resources (scrap)
    const playerResult = await this.db.pool.query(
      `SELECT resources FROM players WHERE "userId" = $1`,
      [userId]
    );
    const player = playerResult.rows[0];
    if (!player) {
      return { success: false, error: "Player not found" };
    }

    const resources = player.resources || {};
    const scrap = Number(resources.scrap ?? 0);

    if (scrap < cost) {
      return { success: false, error: "Not enough scrap" };
    }

    // Deduct resources and upgrade
    resources.scrap = scrap - cost;
    await this.db.pool.query(
      `UPDATE players SET resources = $1 WHERE "userId" = $2`,
      [JSON.stringify(resources), userId]
    );

    const newLevel = base.level + 1;
    await this.db.pool.query(
      `UPDATE user_bases SET level = $1, experience = experience + 100, updated_at = NOW() WHERE user_id = $2`,
      [newLevel, userId]
    );

    return { success: true, level: newLevel };
  }

  /** Start upgrading a module */
  async upgradeModule(
    userId: number,
    moduleKey: string
  ): Promise<{ success: boolean; endsAt?: Date; error?: string }> {
    const base = await this.getOrCreateBase(userId);
    const moduleDef = BASE_MODULES.find((m) => m.key === moduleKey);

    if (!moduleDef) {
      return { success: false, error: "Module not found" };
    }

    if (!isModuleUnlocked(moduleDef, base.level)) {
      return { success: false, error: "Module locked" };
    }

    // Get current module level
    const moduleResult = await this.db.pool.query(
      `SELECT level, upgrade_ends_at FROM user_base_modules WHERE user_id = $1 AND module_id = (SELECT id FROM base_modules WHERE key = $2)`,
      [userId, moduleKey]
    );

    const currentLevel = moduleResult.rows[0]?.level ?? 0;
    const upgradeEndsAt = moduleResult.rows[0]?.upgrade_ends_at;

    // Check if already upgrading
    if (upgradeEndsAt && new Date(upgradeEndsAt) > new Date()) {
      return { success: false, error: "Module already upgrading" };
    }

    if (currentLevel >= moduleDef.maxLevel) {
      return { success: false, error: "Module at max level" };
    }

    const cost = getModuleUpgradeCost(moduleDef, currentLevel);
    const resource = moduleDef.baseUpgradeResource;

    // Check resources
    const playerResult = await this.db.pool.query(
      `SELECT resources FROM players WHERE "userId" = $1`,
      [userId]
    );
    const player = playerResult.rows[0];
    if (!player) {
      return { success: false, error: "Player not found" };
    }

    const resources = player.resources || {};
    const available = Number(resources[resource] ?? 0);

    if (available < cost) {
      return { success: false, error: `Not enough ${resource}` };
    }

    // Deduct resources
    resources[resource] = available - cost;
    await this.db.pool.query(
      `UPDATE players SET resources = $1 WHERE "userId" = $2`,
      [JSON.stringify(resources), userId]
    );

    // Start upgrade
    const upgradeTime = getModuleUpgradeTime(moduleDef, currentLevel);
    const endsAt = new Date(Date.now() + upgradeTime);

    await this.db.pool.query(
      `INSERT INTO user_base_modules (user_id, module_id, level, upgrade_started_at, upgrade_ends_at)
       VALUES ($1, (SELECT id FROM base_modules WHERE key = $2), $3, NOW(), $4)
       ON CONFLICT (user_id, module_id) DO UPDATE SET
         upgrade_started_at = NOW(),
         upgrade_ends_at = $4`,
      [userId, moduleKey, currentLevel + 1, endsAt]
    );

    return { success: true, endsAt };
  }

  /** Complete any finished module upgrades */
  async completeUpgrades(userId: number): Promise<void> {
    await this.db.pool.query(
      `UPDATE user_base_modules
       SET level = level + 1, upgrade_started_at = NULL, upgrade_ends_at = NULL
       WHERE user_id = $1 AND upgrade_ends_at IS NOT NULL AND upgrade_ends_at <= NOW()`,
      [userId]
    );
  }

  /** Get base info for viewing another user's base */
  async viewBase(targetUserId: number): Promise<BaseInfo | null> {
    // Check if target user exists
    const userResult = await this.db.pool.query(
      `SELECT id FROM users WHERE id = $1`,
      [targetUserId]
    );
    if (userResult.rows.length === 0) {
      return null;
    }

    return this.getBaseInfo(targetUserId);
  }
}