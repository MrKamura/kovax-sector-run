import {
  computeKeeperAppearance,
  normalizePlaystyle,
  EMPTY_PLAYSTYLE_COUNTERS,
  type KeeperAppearance,
  type KeeperPlaystyle,
  type PlaystyleCounterKey,
} from "../shared/keeperAppearance";
import type { DbService } from "./db.service";
import type { PresenceService } from "./presence.service";
import type { BroadcastService } from "./broadcast.service";
import type { TournamentService } from "./tournament.service";
import type { PresenceEntry } from "./types";

type MutationLike = {
  skillLevels?: Record<string, number>;
};

type AppearanceServices = {
  db: DbService;
  presence?: PresenceService;
  broadcast?: BroadcastService;
  tournament?: TournamentService;
};

async function loadPlaystyleBundle(
  services: AppearanceServices,
  userId: number
): Promise<KeeperPlaystyle> {
  const row = await services.db.getPlayerByUserId(userId);
  const fromPlayer = normalizePlaystyle(row?.playstyle ?? EMPTY_PLAYSTYLE_COUNTERS);
  let kills: KeeperPlaystyle = {};
  if (services.tournament) {
    try {
      kills = await services.tournament.getPlaystyleKillStats(userId);
    } catch {
      /* ignore */
    }
  } else {
    // Best-effort without tournament service: query if pool available
    try {
      if (!services.db.pool_ended) {
        const r = await services.db.pool.query(
          `SELECT monster_kills_week, monster_kills_total, pvp_kills_week, pvp_kills_total, revenge_kills_week
           FROM player_tournament_stats WHERE user_id = $1`,
          [userId]
        );
        const s = r.rows[0];
        if (s) {
          kills = {
            mobKillsWeek: Number(s.monster_kills_week) || 0,
            mobKillsTotal: Number(s.monster_kills_total) || 0,
            pvpKillsWeek: Number(s.pvp_kills_week) || 0,
            pvpKillsTotal: Number(s.pvp_kills_total) || 0,
            revengeKillsWeek: Number(s.revenge_kills_week) || 0,
          };
        }
      }
    } catch {
      /* table may be empty */
    }
  }
  return { ...fromPlayer, ...kills };
}

/** Load mutations + playstyle and compute appearance for a player level. */
export async function computeAppearanceForUser(
  services: AppearanceServices,
  userId: number,
  level: number
): Promise<KeeperAppearance> {
  const row = await services.db.getPlayerByUserId(userId);
  const mutations = (row?.mutations ?? null) as MutationLike | null;
  const skillLevels =
    mutations?.skillLevels && typeof mutations.skillLevels === "object"
      ? mutations.skillLevels
      : {};
  const playstyle = await loadPlaystyleBundle(services, userId);
  return computeKeeperAppearance(level, skillLevels, playstyle, userId);
}

/** Update presence.appearance and broadcast if the player is online. */
export async function refreshPresenceAppearance(
  services: AppearanceServices,
  userId: number
): Promise<KeeperAppearance | null> {
  const entry = services.presence?.getEntry(userId);
  if (!entry || !services.presence) return null;
  const appearance = await computeAppearanceForUser(services, userId, entry.level || 1);
  entry.appearance = appearance;
  entry.updatedAt = Date.now();
  services.presence.setEntry(userId, entry);
  if (entry.sectorId && services.broadcast) {
    services.broadcast.broadcastPresence(entry.sectorId, services.presence);
  }
  // Save to DB for persistence across restarts
  try {
    await services.db.updatePlayer(userId, { appearance });
  } catch (err) {
    console.error('Failed to save appearance to DB:', err);
  }
  return appearance;
}

export function attachAppearance(entry: PresenceEntry, appearance: KeeperAppearance): void {
  entry.appearance = appearance;
}

/** Increment a skill-use counter and optionally refresh appearance. */
export async function recordPlaystyleSkillUse(
  services: AppearanceServices,
  userId: number,
  key: PlaystyleCounterKey,
  refresh = true
): Promise<void> {
  try {
    const row = await services.db.getPlayerByUserId(userId);
    const current = normalizePlaystyle(row?.playstyle ?? EMPTY_PLAYSTYLE_COUNTERS);
    const next = {
      healUses: current.healUses ?? 0,
      shieldUses: current.shieldUses ?? 0,
      furyUses: current.furyUses ?? 0,
      warpUses: current.warpUses ?? 0,
      gravityUses: current.gravityUses ?? 0,
      hasteUses: current.hasteUses ?? 0,
    };
    next[key] = (next[key] ?? 0) + 1;
    await services.db.updatePlayer(userId, { playstyle: next });
    if (refresh) {
      await refreshPresenceAppearance(services, userId);
    }
  } catch (err) {
    console.error("recordPlaystyleSkillUse failed:", err);
  }
}
