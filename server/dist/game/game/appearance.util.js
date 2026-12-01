"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeAppearanceForUser = computeAppearanceForUser;
exports.refreshPresenceAppearance = refreshPresenceAppearance;
exports.attachAppearance = attachAppearance;
exports.recordPlaystyleSkillUse = recordPlaystyleSkillUse;
const keeperAppearance_1 = require("../shared/keeperAppearance");
async function loadPlaystyleBundle(services, userId) {
    const row = await services.db.getPlayerByUserId(userId);
    const fromPlayer = (0, keeperAppearance_1.normalizePlaystyle)(row?.playstyle ?? keeperAppearance_1.EMPTY_PLAYSTYLE_COUNTERS);
    let kills = {};
    if (services.tournament) {
        try {
            kills = await services.tournament.getPlaystyleKillStats(userId);
        }
        catch {
            /* ignore */
        }
    }
    else {
        // Best-effort without tournament service: query if pool available
        try {
            if (!services.db.pool_ended) {
                const r = await services.db.pool.query(`SELECT monster_kills_week, monster_kills_total, pvp_kills_week, pvp_kills_total, revenge_kills_week
           FROM player_tournament_stats WHERE user_id = $1`, [userId]);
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
        }
        catch {
            /* table may be empty */
        }
    }
    return { ...fromPlayer, ...kills };
}
/** Load mutations + playstyle and compute appearance for a player level. */
async function computeAppearanceForUser(services, userId, level) {
    const row = await services.db.getPlayerByUserId(userId);
    const mutations = (row?.mutations ?? null);
    const skillLevels = mutations?.skillLevels && typeof mutations.skillLevels === "object"
        ? mutations.skillLevels
        : {};
    const playstyle = await loadPlaystyleBundle(services, userId);
    return (0, keeperAppearance_1.computeKeeperAppearance)(level, skillLevels, playstyle);
}
/** Update presence.appearance and broadcast if the player is online. */
async function refreshPresenceAppearance(services, userId) {
    const entry = services.presence?.getEntry(userId);
    if (!entry || !services.presence)
        return null;
    const appearance = await computeAppearanceForUser(services, userId, entry.level || 1);
    entry.appearance = appearance;
    entry.updatedAt = Date.now();
    services.presence.setEntry(userId, entry);
    if (entry.sectorId && services.broadcast) {
        services.broadcast.broadcastPresence(entry.sectorId, services.presence);
    }
    return appearance;
}
function attachAppearance(entry, appearance) {
    entry.appearance = appearance;
}
/** Increment a skill-use counter and optionally refresh appearance. */
async function recordPlaystyleSkillUse(services, userId, key, refresh = true) {
    try {
        const row = await services.db.getPlayerByUserId(userId);
        const current = (0, keeperAppearance_1.normalizePlaystyle)(row?.playstyle ?? keeperAppearance_1.EMPTY_PLAYSTYLE_COUNTERS);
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
    }
    catch (err) {
        console.error("recordPlaystyleSkillUse failed:", err);
    }
}
