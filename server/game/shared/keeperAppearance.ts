/**
 * Keeper visual evolution — cosmetics from level, mutation skills, and playstyle.
 * Does NOT alter combat formulas; collisionScale is capped for fairness.
 */

export type KeeperArchetype =
  | "base"
  | "predator"
  | "hunter"
  | "warden"
  | "anomaly"
  | "berserk";

export type KeeperAccent =
  | "beam"
  | "shield"
  | "haste"
  | "heal"
  | "fury"
  | "warp"
  | "gravity";

/** Runtime / persisted playstyle signals (Phase 3). */
export type KeeperPlaystyle = {
  mobKillsWeek?: number;
  mobKillsTotal?: number;
  pvpKillsWeek?: number;
  pvpKillsTotal?: number;
  revengeKillsWeek?: number;
  healUses?: number;
  shieldUses?: number;
  furyUses?: number;
  warpUses?: number;
  gravityUses?: number;
  hasteUses?: number;
};

/** Visual evolution ladder. Tier 6 = max-level monster transformation. */
export type KeeperSizeTier = 1 | 2 | 3 | 4 | 5 | 6;

export const KEEPER_SIZE_TIER_LABELS: Record<KeeperSizeTier, string> = {
  1: "Циста",
  2: "Росток",
  3: "Венец",
  4: "Веретено",
  5: "Реликт",
  6: "Разлом",
};

/** Player level cap — matches `MAX_PLAYER_LEVEL` in game constants. */
export const KEEPER_MONSTER_LEVEL = 100;

export type KeeperAppearance = {
  sizeTier: KeeperSizeTier;
  /** Visual sprite scale multiplier (on top of ship base scale). */
  scale: number;
  /** Hitbox scale multiplier — capped below visual scale. */
  collisionScale: number;
  /** Phaser tint 0xRRGGBB */
  tint: number;
  /** Aura alpha 0..1 */
  glow: number;
  archetype: KeeperArchetype;
  accents: KeeperAccent[];
  /**
   * Stable per-player visual DNA (uint32). Same user always gets the same
   * head/tail/eye bias; cosmetics only.
   */
  dnaSeed: number;
};

export function isMonsterForm(tier: number | null | undefined): boolean {
  return tier === 6;
}

/** True when persisted cosmetics lag behind level (e.g. max-level monster unlock). */
export function appearanceOutOfSyncWithLevel(
  appearance: KeeperAppearance | null | undefined,
  level: number
): boolean {
  if (!appearance) return true;
  return appearance.sizeTier !== sizeTierFromLevel(level);
}

/** FNV-1a → unsigned 32-bit seed so each account has a unique life-form. */
export function dnaSeedFromUserId(userId: number | string | null | undefined): number {
  const s = String(userId ?? "0");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const EMPTY_PLAYSTYLE_COUNTERS = {
  healUses: 0,
  shieldUses: 0,
  furyUses: 0,
  warpUses: 0,
  gravityUses: 0,
  hasteUses: 0,
} as const;

const SKILL_ACCENT: Record<string, KeeperAccent> = {
  continuous_laser: "beam",
  immunity_5s: "shield",
  movement_speed_5s: "haste",
  healing_5s: "heal",
  fury_7s: "fury",
  teleport_3s: "warp",
  gravity_pit: "gravity",
};

const ARCHETYPE_TINT: Record<KeeperArchetype, number> = {
  base: 0xffffff,
  predator: 0xff6b4a,
  hunter: 0xf1c40f,
  warden: 0x5dade2,
  anomaly: 0xb07cff,
  berserk: 0xe74c3c,
};

export function sizeTierFromLevel(level: number): KeeperSizeTier {
  const lv = Math.max(1, Math.min(KEEPER_MONSTER_LEVEL, Math.floor(level || 1)));
  if (lv >= KEEPER_MONSTER_LEVEL) return 6; // Разлом — только 100 уровень
  if (lv >= 65) return 5; // Реликт: 65–99
  if (lv >= 49) return 4; // Веретено: 49–64
  if (lv >= 33) return 3; // Венец: 33–48
  if (lv >= 17) return 2; // Росток: 17–32
  return 1; // Циста: 1–16
}

function levelOf(skillLevels: Record<string, number>, id: string): number {
  const n = Number(skillLevels[id] ?? 0);
  return Number.isFinite(n) ? Math.max(0, Math.min(5, Math.floor(n))) : 0;
}

function n(v: unknown): number {
  const x = Number(v ?? 0);
  return Number.isFinite(x) && x > 0 ? x : 0;
}

/** Soft weight so early skill builds still matter vs raw kill counts. */
function soft(count: number, mult = 1): number {
  return Math.log1p(Math.max(0, count)) * mult;
}

function pickArchetype(
  skillLevels: Record<string, number>,
  playstyle: KeeperPlaystyle = {}
): KeeperArchetype {
  const beam = levelOf(skillLevels, "continuous_laser");
  const fury = levelOf(skillLevels, "fury_7s");
  const shield = levelOf(skillLevels, "immunity_5s");
  const heal = levelOf(skillLevels, "healing_5s");
  const haste = levelOf(skillLevels, "movement_speed_5s");
  const warp = levelOf(skillLevels, "teleport_3s");
  const gravity = levelOf(skillLevels, "gravity_pit");

  const mobW = soft(n(playstyle.mobKillsWeek), 1.1) + soft(n(playstyle.mobKillsTotal), 0.35);
  const pvpW = soft(n(playstyle.pvpKillsWeek), 1.6) + soft(n(playstyle.pvpKillsTotal), 0.45);
  const revengeW = soft(n(playstyle.revengeKillsWeek), 2);
  const healW = soft(n(playstyle.healUses), 1.4);
  const shieldW = soft(n(playstyle.shieldUses), 1.4);
  const furyW = soft(n(playstyle.furyUses), 1.5);
  const warpW = soft(n(playstyle.warpUses), 1.6);
  const gravityW = soft(n(playstyle.gravityUses), 1.3);
  const hasteW = soft(n(playstyle.hasteUses), 1.2);

  const scores: Record<KeeperArchetype, number> = {
    base: 0,
    // PvE farmer / beam build
    predator: beam * 2 + fury + mobW * 1.2 + soft(n(playstyle.mobKillsWeek), 0.4),
    // Aggressive PvP + fury
    berserk: fury * 3 + beam + furyW * 1.4 + pvpW * 0.7,
    // Defense / sustain
    warden: shield * 2 + heal * 2 + healW + shieldW,
    // PvP hunter / mobility pressure
    hunter: haste * 2 + gravity + pvpW * 1.3 + revengeW + hasteW * 0.8,
    // Utility / control
    anomaly: warp * 3 + gravity * 2 + warpW + gravityW,
  };

  let best: KeeperArchetype = "base";
  let bestScore = 0;
  for (const key of Object.keys(scores) as KeeperArchetype[]) {
    if (key === "base") continue;
    if (scores[key] > bestScore) {
      bestScore = scores[key];
      best = key;
    }
  }
  // Need a little signal so fresh accounts stay "base"
  return bestScore >= 1.5 ? best : "base";
}

function collectAccents(skillLevels: Record<string, number>): KeeperAccent[] {
  const ranked: { accent: KeeperAccent; lvl: number }[] = [];
  for (const [skillId, accent] of Object.entries(SKILL_ACCENT)) {
    const lvl = levelOf(skillLevels, skillId);
    if (lvl > 0) ranked.push({ accent, lvl });
  }
  ranked.sort((a, b) => b.lvl - a.lvl);
  const out: KeeperAccent[] = [];
  for (const r of ranked) {
    if (!out.includes(r.accent)) out.push(r.accent);
    if (out.length >= 4) break;
  }
  return out;
}

export function normalizePlaystyle(raw: unknown): KeeperPlaystyle {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    mobKillsWeek: n(o.mobKillsWeek),
    mobKillsTotal: n(o.mobKillsTotal),
    pvpKillsWeek: n(o.pvpKillsWeek),
    pvpKillsTotal: n(o.pvpKillsTotal),
    revengeKillsWeek: n(o.revengeKillsWeek),
    healUses: n(o.healUses),
    shieldUses: n(o.shieldUses),
    furyUses: n(o.furyUses),
    warpUses: n(o.warpUses),
    gravityUses: n(o.gravityUses),
    hasteUses: n(o.hasteUses),
  };
}

/** Pure function — safe for client and server. */
export function computeKeeperAppearance(
  level: number,
  skillLevels: Record<string, number> = {},
  playstyle: KeeperPlaystyle = {},
  userId?: number | string | null
): KeeperAppearance {
  const sizeTier = sizeTierFromLevel(level);
  const levels = skillLevels ?? {};
  let skillSum = 0;
  for (const id of Object.keys(levels)) {
    skillSum += levelOf(levels, id);
  }

  const style = normalizePlaystyle(playstyle);
  const archetype = pickArchetype(levels, style);
  const accents = collectAccents(levels);

  const monster = sizeTier === 6;
  const rawScale =
    1 +
    (sizeTier - 1) * 0.07 +
    Math.min(15, skillSum) * 0.012 +
    (monster ? 0.18 : 0);
  const scale = Math.max(1, Math.min(1.55, Number(rawScale.toFixed(3))));
  const collisionScale = Math.max(
    1,
    Math.min(1.25, Number(Math.min(scale, 1.25).toFixed(3)))
  );
  const glow = Math.max(
    0,
    Math.min(
      1,
      accents.length * 0.18 +
        (sizeTier - 1) * 0.08 +
        (archetype === "base" ? 0 : 0.08) +
        (monster ? 0.25 : 0)
    )
  );

  return {
    sizeTier,
    scale,
    collisionScale,
    tint: ARCHETYPE_TINT[archetype],
    glow,
    archetype,
    accents,
    dnaSeed: dnaSeedFromUserId(userId),
  };
}

export function appearanceEquals(
  a?: KeeperAppearance | null,
  b?: KeeperAppearance | null
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.sizeTier === b.sizeTier &&
    a.scale === b.scale &&
    a.collisionScale === b.collisionScale &&
    a.tint === b.tint &&
    a.glow === b.glow &&
    a.archetype === b.archetype &&
    a.accents.join(",") === b.accents.join(",") &&
    (a.dnaSeed ?? 0) === (b.dnaSeed ?? 0)
  );
}

const ARCHETYPES: ReadonlySet<string> = new Set([
  "base",
  "predator",
  "hunter",
  "warden",
  "anomaly",
  "berserk",
]);

const ACCENTS: ReadonlySet<string> = new Set([
  "beam",
  "shield",
  "haste",
  "heal",
  "fury",
  "warp",
  "gravity",
]);

/** Normalize DB/REST/WS payload into a KeeperAppearance, or null if unusable. */
export function parseKeeperAppearance(raw: unknown): KeeperAppearance | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const tierNum = Math.floor(Number(o.sizeTier));
  if (![1, 2, 3, 4, 5, 6].includes(tierNum)) return null;
  const archetype =
    typeof o.archetype === "string" && ARCHETYPES.has(o.archetype)
      ? (o.archetype as KeeperArchetype)
      : null;
  if (!archetype) return null;
  const accents = Array.isArray(o.accents)
    ? (o.accents.filter((a): a is KeeperAccent => typeof a === "string" && ACCENTS.has(a)).slice(0, 4))
    : [];
  const scale = Number(o.scale);
  const collisionScale = Number(o.collisionScale);
  const tint = Number(o.tint);
  const glow = Number(o.glow);
  const dnaSeed = Number(o.dnaSeed);
  return {
    sizeTier: tierNum as KeeperSizeTier,
    scale: Number.isFinite(scale) ? Math.max(1, Math.min(1.55, scale)) : 1,
    collisionScale: Number.isFinite(collisionScale)
      ? Math.max(1, Math.min(1.25, collisionScale))
      : 1,
    tint: Number.isFinite(tint) ? tint >>> 0 : ARCHETYPE_TINT[archetype],
    glow: Number.isFinite(glow) ? Math.max(0, Math.min(1, glow)) : 0.15,
    archetype,
    accents,
    dnaSeed: Number.isFinite(dnaSeed) ? dnaSeed >>> 0 : 0,
  };
}

export type PlaystyleCounterKey =
  | "healUses"
  | "shieldUses"
  | "furyUses"
  | "warpUses"
  | "gravityUses"
  | "hasteUses";

export function playstyleKeyForSkillMessage(type: string): PlaystyleCounterKey | null {
  switch (type) {
    case "skill_healing":
      return "healUses";
    case "skill_immunity":
      return "shieldUses";
    case "skill_fury":
      return "furyUses";
    case "skill_teleport":
      return "warpUses";
    case "skill_gravity_pit":
      return "gravityUses";
    case "skill_acceleration":
    case "skill_movement":
      return "hasteUses";
    default:
      return null;
  }
}
