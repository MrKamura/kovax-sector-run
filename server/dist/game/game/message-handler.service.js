"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageHandlerService = void 0;
const quest_ws_handler_1 = require("./handlers/quest-ws.handler");
const constants_1 = require("../config/constants");
const combat_handler_1 = require("./handlers/combat.handler");
const skills_handler_1 = require("./handlers/skills.handler");
const travel_handler_1 = require("./handlers/travel.handler");
const social_handler_1 = require("./handlers/social.handler");
const lifecycle_handler_1 = require("./handlers/lifecycle.handler");
const world_interact_handler_1 = require("./handlers/world-interact.handler");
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
        this.worldInteractHandler = new world_interact_handler_1.WorldInteractHandler(this.services);
    }
    async handle(user, message, socket) {
        const services = this.services;
        if (message.type === "update") {
            await this.lifecycleHandler.handleUpdate(user, message, services);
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
            await this.worldInteractHandler.handlePickupCollect(user, message, services);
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
            await this.worldInteractHandler.handleAsteroidDestroy(user, message, services);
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
            await this.lifecycleHandler.handleTutorialComplete(user, message, services);
            return;
        }
    }
}
exports.MessageHandlerService = MessageHandlerService;
