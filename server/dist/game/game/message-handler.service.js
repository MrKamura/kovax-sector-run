"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageHandlerService = void 0;
const quest_ws_handler_1 = require("./handlers/quest-ws.handler");
const constants_1 = require("../config/constants");
const utils_1 = require("./utils");
const constants_2 = require("../config/constants");
const combat_handler_1 = require("./handlers/combat.handler");
const skills_handler_1 = require("./handlers/skills.handler");
const travel_handler_1 = require("./handlers/travel.handler");
const social_handler_1 = require("./handlers/social.handler");
const lifecycle_handler_1 = require("./handlers/lifecycle.handler");
const appearance_util_1 = require("./appearance.util");
const keeperAppearance_1 = require("../shared/keeperAppearance");
const keeperBase_1 = require("../shared/keeperBase");
function startSpawnImmunityIfNeeded(entry, userId, services) {
    if (!entry || entry.invulnerableUntil < constants_1.SPAWN_IMMUNITY_UNTIL_FIRST_ACTION)
        return;
    const now = Date.now();
    entry.invulnerableUntil = now + constants_1.SPAWN_IMMUNITY_AFTER_ACTION_MS;
    services.presence.setEntry(userId, entry);
    services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
}
/**
 * Handles all WebSocket message types from the game client.
 * Each branch corresponds to message.type.
 * Dependencies are injected once via the constructor (server/container.ts).
 */
class MessageHandlerService {
    constructor(presence, sectorService, broadcast, chat, player, quest, tournament, db) {
        this.services = { presence, sectorService, broadcast, chat, player, quest, tournament, db };
        this.combatHandler = new combat_handler_1.CombatHandler(this.services);
        this.skillsHandler = new skills_handler_1.SkillsHandler(this.services);
        this.travelHandler = new travel_handler_1.TravelHandler(this.services);
        this.questWsHandler = new quest_ws_handler_1.QuestWsHandler(this.services);
        this.socialHandler = new social_handler_1.SocialHandler(this.services);
        this.lifecycleHandler = new lifecycle_handler_1.LifecycleHandler(this.services);
    }
    async handle(user, message, socket) {
        const services = this.services;
        if (message.type === "update") {
            await this.handleUpdate(user, message, services);
            return;
        }
        if (message.type === "player_dead") {
            await this.lifecycleHandler.handlePlayerDead(user, services);
            return;
        }
        if (message.type === "respawn" || message.type === "respawn_vengeance") {
            await this.lifecycleHandler.handleRespawn(user, message, socket, services);
            return;
        }
        if (message.type === "use_black_hole") {
            await this.travelHandler.handleUseBlackHole(user, message, services);
            return;
        }
        if (message.type === "travel_lower_grade") {
            await this.travelHandler.handleTravelLowerGrade(user, message, services);
            return;
        }
        if (message.type === "pickup_collect") {
            await this.handlePickupCollect(user, message, services);
            return;
        }
        if (message.type === "skill_immunity" || message.type === "skill_healing" ||
            message.type === "skill_fury" || message.type === "skill_gravity_pit" ||
            message.type === "skill_teleport") {
            this.skillsHandler.handle(user, message, socket, services);
            return;
        }
        if (message.type === "enemy_hit") {
            await this.combatHandler.handleEnemyHit(user, message, services);
            return;
        }
        if (message.type === "player_hit") {
            await this.combatHandler.handlePlayerHit(user, message, services);
            return;
        }
        if (message.type === "start_quest") {
            await this.questWsHandler.handleStartQuest(user, message);
            return;
        }
        if (message.type === "cancel_quest") {
            await this.questWsHandler.handleCancelQuest(user, message);
            return;
        }
        if (message.type === "asteroid_destroy") {
            this.handleAsteroidDestroy(user, message, services);
            return;
        }
        if (message.type === "chat_message" || message.type === "chat_history_request" ||
            message.type === "tournament_leaderboard" || message.type === "request_exit") {
            this.socialHandler.handle(user, message, socket, services);
            return;
        }
        if (message.type === "disconnect") {
            socket.close(1000);
            return;
        }
        if (message.type === "tutorial_complete") {
            this.handleTutorialComplete(user, message, services);
            return;
        }
    }
    handleTutorialComplete(user, message, services) {
        const entry = services.presence.getEntry(user.id);
        if (!entry)
            return;
        const durationMs = Math.min(15000, Math.max(5000, Number(message.durationMs) || 10000));
        entry.invulnerableUntil = Date.now() + durationMs;
        services.presence.setEntry(user.id, entry);
        if (entry.sectorId)
            services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        services.broadcast.sendSelfUpdate(user.id, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
    }
    async handleUpdate(user, message, services) {
        const next = services.presence.getEntry(user.id);
        if (!next)
            return;
        startSpawnImmunityIfNeeded(next, user.id, services);
        const newX = Number.isFinite(Number(message.x)) ? Number(message.x) : next.x;
        const newY = Number.isFinite(Number(message.y)) ? Number(message.y) : next.y;
        const moved = newX !== next.x || newY !== next.y;
        if (moved)
            startSpawnImmunityIfNeeded(next, user.id, services);
        next.x = newX;
        next.y = newY;
        next.rotation = Number.isFinite(Number(message.rotation)) ? Number(message.rotation) : next.rotation;
        next.shipChoice = keeperBase_1.BASE_KEEPER_ID;
        const level = Number(message.level);
        const health = Number(message.health);
        const maxHealth = Number(message.maxHealth);
        const firingAt = message.firingAt == null ? null : Number(message.firingAt ?? 0);
        if (Number.isFinite(health) && health >= 0)
            next.health = health;
        if (Number.isFinite(maxHealth) && maxHealth > 0)
            next.maxHealth = maxHealth;
        if (Number.isFinite(level) && level > 0)
            next.level = level;
        next.firingAt = Number.isFinite(firingAt) ? firingAt : null;
        next.updatedAt = Date.now();
        services.presence.setEntry(user.id, next);
        if (next.sectorId)
            services.broadcast.broadcastPresence(next.sectorId, services.presence);
        const now = Date.now();
        if (now - next.lastSavedAt > 2000) {
            next.lastSavedAt = now;
            void services.player.savePlayerPosition(next, services.db);
        }
    }
    async handlePickupCollect(user, message, services) {
        const pickupId = Number(message.pickupId);
        const entry = services.presence.getEntry(user.id);
        if (entry)
            startSpawnImmunityIfNeeded(entry, user.id, services);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        if (!sector)
            return;
        const pickup = sector.world.pickups.get(pickupId);
        if (pickup) {
            sector.world.pickups.delete(pickupId);
            if (pickup.resource === "tokens" && (pickup.amount == null || pickup.amount > 0)) {
                const addTokens = Math.max(1, Number(pickup.amount) || 1);
                try {
                    const player = await services.db.getPlayerByUserId(user.id);
                    if (player) {
                        const resources = player.resources || { scrap: 0, tokens: 0 };
                        const nextResources = {
                            scrap: Number(resources.scrap ?? 0) || 0,
                            tokens: (Number(resources.tokens ?? 0) || 0) + addTokens,
                        };
                        await services.db.updatePlayer(user.id, { resources: nextResources });
                        services.broadcast.sendPlayerUpdate(user.id, { resources: nextResources }, services.presence);
                    }
                }
                catch (err) {
                    console.error("Failed to grant token pickup:", err);
                }
            }
            else if (pickup.resource !== "tokens") {
                setTimeout(() => {
                    services.sectorService.spawnPickupPublic(sector, pickup.resource, (0, utils_1.randBetween)(100, sector.config.width - 100), (0, utils_1.randBetween)(100, sector.config.height - 100));
                    services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
                }, constants_2.PICKUP_RESPAWN_MS);
            }
            services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }
    }
    noteSkillPlaystyle(user, messageType, services) {
        const key = (0, keeperAppearance_1.playstyleKeyForSkillMessage)(messageType);
        if (!key)
            return;
        void (0, appearance_util_1.recordPlaystyleSkillUse)(services, user.id, key, true);
    }
    handleAsteroidDestroy(user, message, services) {
        const asteroidId = Number(message.asteroidId);
        const entry = services.presence.getEntry(user.id);
        const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
        if (sector && sector.world.asteroids.delete(asteroidId)) {
            services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }
    }
}
exports.MessageHandlerService = MessageHandlerService;
