"use strict";
/**
 * Keeper visual evolution — cosmetics from level, mutation skills, and playstyle.
 * Does NOT alter combat formulas; collisionScale is capped for fairness.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.EMPTY_PLAYSTYLE_COUNTERS = void 0;
exports.normalizePlaystyle = normalizePlaystyle;
exports.computeKeeperAppearance = computeKeeperAppearance;
exports.appearanceEquals = appearanceEquals;
exports.playstyleKeyForSkillMessage = playstyleKeyForSkillMessage;
exports.EMPTY_PLAYSTYLE_COUNTERS = {
    healUses: 0,
    shieldUses: 0,
    furyUses: 0,
    warpUses: 0,
    gravityUses: 0,
    hasteUses: 0,
};
const SKILL_ACCENT = {
    continuous_laser: "beam",
    immunity_5s: "shield",
    movement_speed_5s: "haste",
    healing_5s: "heal",
    fury_7s: "fury",
    teleport_3s: "warp",
    gravity_pit: "gravity",
};
const ARCHETYPE_TINT = {
    base: 0xffffff,
    predator: 0xff6b4a,
    hunter: 0xf1c40f,
    warden: 0x5dade2,
    anomaly: 0xb07cff,
    berserk: 0xe74c3c,
};
function sizeTierFromLevel(level) {
    const lv = Math.max(1, Math.min(100, Math.floor(level || 1)));
    if (lv >= 80)
        return 5;
    if (lv >= 55)
        return 4;
    if (lv >= 35)
        return 3;
    if (lv >= 15)
        return 2;
    return 1;
}
function levelOf(skillLevels, id) {
    const n = Number(skillLevels[id] ?? 0);
    return Number.isFinite(n) ? Math.max(0, Math.min(5, Math.floor(n))) : 0;
}
function n(v) {
    const x = Number(v ?? 0);
    return Number.isFinite(x) && x > 0 ? x : 0;
}
/** Soft weight so early skill builds still matter vs raw kill counts. */
function soft(count, mult = 1) {
    return Math.log1p(Math.max(0, count)) * mult;
}
function pickArchetype(skillLevels, playstyle = {}) {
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
    const scores = {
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
    let best = "base";
    let bestScore = 0;
    for (const key of Object.keys(scores)) {
        if (key === "base")
            continue;
        if (scores[key] > bestScore) {
            bestScore = scores[key];
            best = key;
        }
    }
    // Need a little signal so fresh accounts stay "base"
    return bestScore >= 1.5 ? best : "base";
}
function collectAccents(skillLevels) {
    const ranked = [];
    for (const [skillId, accent] of Object.entries(SKILL_ACCENT)) {
        const lvl = levelOf(skillLevels, skillId);
        if (lvl > 0)
            ranked.push({ accent, lvl });
    }
    ranked.sort((a, b) => b.lvl - a.lvl);
    const out = [];
    for (const r of ranked) {
        if (!out.includes(r.accent))
            out.push(r.accent);
        if (out.length >= 4)
            break;
    }
    return out;
}
function normalizePlaystyle(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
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
function computeKeeperAppearance(level, skillLevels = {}, playstyle = {}) {
    const sizeTier = sizeTierFromLevel(level);
    const levels = skillLevels ?? {};
    let skillSum = 0;
    for (const id of Object.keys(levels)) {
        skillSum += levelOf(levels, id);
    }
    const style = normalizePlaystyle(playstyle);
    const archetype = pickArchetype(levels, style);
    const accents = collectAccents(levels);
    const rawScale = 1 + (sizeTier - 1) * 0.07 + Math.min(15, skillSum) * 0.012;
    const scale = Math.max(1, Math.min(1.5, Number(rawScale.toFixed(3))));
    const collisionScale = Math.max(1, Math.min(1.25, Number(Math.min(scale, 1.25).toFixed(3))));
    const glow = Math.max(0, Math.min(1, accents.length * 0.18 + (sizeTier - 1) * 0.08 + (archetype === "base" ? 0 : 0.08)));
    return {
        sizeTier,
        scale,
        collisionScale,
        tint: ARCHETYPE_TINT[archetype],
        glow,
        archetype,
        accents,
    };
}
function appearanceEquals(a, b) {
    if (!a && !b)
        return true;
    if (!a || !b)
        return false;
    return (a.sizeTier === b.sizeTier &&
        a.scale === b.scale &&
        a.collisionScale === b.collisionScale &&
        a.tint === b.tint &&
        a.glow === b.glow &&
        a.archetype === b.archetype &&
        a.accents.join(",") === b.accents.join(","));
}
function playstyleKeyForSkillMessage(type) {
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
