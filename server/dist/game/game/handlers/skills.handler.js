"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SkillsHandler = void 0;
const constants_1 = require("../../config/constants");
const utils_1 = require("../utils");
const appearance_util_1 = require("../appearance.util");
const keeperAppearance_1 = require("../../shared/keeperAppearance");
/**
 * Skill-specific message handlers extracted from MessageHandlerService
 * Handles skill_immunity, skill_healing, skill_fury, skill_gravity_pit, skill_teleport message types
 */
class SkillsHandler {
    constructor(services) {
        this.skillHandlers = {
            "skill_immunity": (user, message, services, socket) => {
                const entry = services.presence.getEntry(user.id);
                if (entry)
                    this.startSpawnImmunityIfNeeded(entry, user.id);
                if (!this.isValidSafeZoneCheck(entry, services) && entry) {
                    this.handleSimpleDurationSkill(entry, message, services, "skill_immunity", "invulnerableUntil", 10000, 5000);
                }
            },
            "skill_healing": (user, message, services, socket) => {
                const entry = services.presence.getEntry(user.id);
                if (entry)
                    this.startSpawnImmunityIfNeeded(entry, user.id);
                if (!this.isValidSafeZoneCheck(entry, services) && entry) {
                    const durationMs = Math.min(10000, Math.max(1000, Number(message.durationMs) || 5000));
                    entry.healingExpiresAt = Date.now() + durationMs;
                    entry.lastHealingRegenAt = 0;
                    services.broadcast.broadcastPresence(entry.sectorId, services.presence);
                    this.noteSkillPlaystyle(user, "skill_healing");
                }
            },
            "skill_fury": (user, message, services, socket) => {
                const entry = services.presence.getEntry(user.id);
                if (entry)
                    this.startSpawnImmunityIfNeeded(entry, user.id);
                if (!this.isValidSafeZoneCheck(entry, services) && entry) {
                    this.handleFurySkill(entry, message, services);
                }
            },
            "skill_gravity_pit": (user, message, services, socket) => {
                const entry = services.presence.getEntry(user.id);
                if (entry)
                    this.startSpawnImmunityIfNeeded(entry, user.id);
                if (!this.isValidSafeZoneCheck(entry, services) && entry) {
                    this.handleGravityPitSkill(entry, message, services);
                }
            },
            "skill_teleport": (user, message, services, socket) => {
                const entry = services.presence.getEntry(user.id);
                if (entry)
                    this.startSpawnImmunityIfNeeded(entry, user.id);
                if (!this.isValidSafeZoneCheck(entry, services) && entry) {
                    this.handleTeleportSkill(entry, message, services, socket);
                }
            }
        };
        this.services = services;
    }
    startSpawnImmunityIfNeeded(entry, userId) {
        if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
            return;
        const now = Date.now();
        entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
        this.services.presence.setEntry(userId, entry);
        this.services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, this.services.presence);
    }
    noteSkillPlaystyle(user, messageType) {
        const key = (0, keeperAppearance_1.playstyleKeyForSkillMessage)(messageType);
        if (!key)
            return;
        void (0, appearance_util_1.recordPlaystyleSkillUse)(this.services, user.id, key, true);
    }
    isValidSafeZoneCheck(entry, services) {
        if (!entry)
            return false;
        const sector = this.services.sectorService.sectors.get(entry.sectorId);
        const zone = sector?.world?.safeZone;
        return !(!zone || zone.expiresAt <= Date.now() || this.services.sectorService.isInsideSafeZone(zone, entry.x, entry.y));
    }
    handleSimpleDurationSkill(entry, message, services, messageType, fieldName, maxDurationMs, defaultDurationMs) {
        const durationMs = Math.min(maxDurationMs, Math.max(1000, Number(message.durationMs) || defaultDurationMs));
        entry[fieldName] = Date.now() + durationMs;
        services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        this.noteSkillPlaystyle({ id: entry.userId }, messageType);
    }
    handleFurySkill(entry, message, services) {
        const durationMs = Math.min(15000, Math.max(1000, Number(message.durationMs) || 7000));
        const furyDamageMult = Number(message.furyDamageMult);
        entry.furyExpiresAt = Date.now() + durationMs;
        entry.furyDamageMult = Number.isFinite(furyDamageMult) && furyDamageMult >= 1 && furyDamageMult <= 2
            ? furyDamageMult
            : constants_1.FURY_DAMAGE_MULT;
        services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        this.noteSkillPlaystyle({ id: entry.userId }, "skill_fury");
    }
    handleGravityPitSkill(entry, message, services) {
        const sector = this.services.sectorService.sectors.get(entry.sectorId);
        if (!sector)
            return;
        const margin = 100;
        const x = Math.min(sector.config.width - margin, Math.max(margin, entry.x));
        const y = Math.min(sector.config.height - margin, Math.max(margin, entry.y));
        const durationMs = Math.min(15000, Math.max(2000, Number(message.durationMs) || constants_1.GRAVITY_PIT_DURATION_MS));
        const radius = Math.min(300, Math.max(80, Number(message.radius) || constants_1.GRAVITY_PIT_RADIUS));
        if (!Array.isArray(sector.world.gravityPits))
            sector.world.gravityPits = [];
        sector.world.gravityPits.push({
            id: `gp-${Date.now()}-${(0, utils_1.randInt)(100, 999)}`,
            x,
            y,
            radius,
            expiresAt: Date.now() + durationMs,
            ownerUserId: entry.userId,
        });
        services.broadcast.broadcastWorld(entry.sectorId, this.services.sectorService, this.services.presence);
        this.noteSkillPlaystyle({ id: entry.userId }, "skill_gravity_pit");
    }
    handleTeleportSkill(entry, message, services, socket) {
        const sector = this.services.sectorService.sectors.get(entry.sectorId);
        if (!sector)
            return;
        const width = sector.config.width;
        const height = sector.config.height;
        const margin = 120;
        const castTimeMs = Math.min(5000, Math.max(500, Number(message.durationMs) || 3000));
        this.noteSkillPlaystyle({ id: entry.userId }, "skill_teleport");
        setTimeout(() => {
            const current = services.presence.getEntry(entry.userId);
            const currentSector = current ? services.sectorService.sectors.get(current.sectorId) : null;
            if (!current || !currentSector || currentSector.id !== sector.id)
                return;
            const x = (0, utils_1.randBetween)(margin, width - margin);
            const y = (0, utils_1.randBetween)(margin, height - margin);
            current.x = x;
            current.y = y;
            current.updatedAt = Date.now();
            services.presence.setEntry(entry.userId, current);
            services.broadcast.broadcastPresence(current.sectorId, services.presence);
            try {
                socket.send(JSON.stringify({ type: "teleport_complete", x, y }));
            }
            catch {
                // client may have disconnected
            }
        }, castTimeMs);
    }
    handle(user, message, socket, services) {
        const handler = this.skillHandlers[message.type];
        if (handler) {
            handler(user, message, services, socket);
        }
    }
}
exports.SkillsHandler = SkillsHandler;
