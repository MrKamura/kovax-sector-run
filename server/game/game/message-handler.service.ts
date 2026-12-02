import type { GameSocket } from "./types";
import type { PresenceEntry } from "./types";
import type { ResolvedUser } from "./db.service";
import type { PresenceService } from "./presence.service";
import type { SectorService } from "./sector.service";
import type { BroadcastService } from "./broadcast.service";
import type { ChatService } from "./chat.service";
import type { PlayerService } from "./player.service";
import type { QuestService } from "./quest.service";
import type { TournamentService } from "./tournament.service";
import type { DbService } from "./db.service";
import { QuestWsHandler } from "./handlers/quest-ws.handler";
import type { HandlerServices } from "./handlers/types";
import { SPAWN_IMMUNITY_UNTIL_FIRST_ACTION, SPAWN_IMMUNITY_AFTER_ACTION_MS } from "../config/constants";
import {
  randBetween,
  randInt,
  expToNextLevel,
  playerStatsForLevel,
  getMonsterProgressEntry,
  normalizeMonsterChoice,
  energyCapForLevel,
  tokensForMobLevel,
} from "./utils";
import {
  VENGEANCE_DURATION_MS,
  VENGEANCE_DAMAGE_MULT,
  FURY_DAMAGE_MULT,
  GRAVITY_PIT_RADIUS,
  GRAVITY_PIT_DURATION_MS,
  ENEMY_RESPAWN_MS,
  PICKUP_RESPAWN_MS,
  EXIT_GRACE_MS,
  MIN_PLAYER_LEVEL_FOR_SECTOR_LEVEL,
  DEATH_PENALTY_BASE_PERCENT_MIN,
  DEATH_PENALTY_BASE_PERCENT_MAX,
  PVE_DEATH_PENALTY_PERCENT_BY_GRADE,
  PVP_DEATH_PENALTY_PERCENT_BY_GRADE,
  PVP_DEATH_PENALTY_EXTRA_MULT,
} from "../config/constants";
import { CombatHandler } from "./handlers/combat.handler";
import { SkillsHandler } from "./handlers/skills.handler";
import { TravelHandler } from "./handlers/travel.handler";
import { SocialHandler } from "./handlers/social.handler";
import { LifecycleHandler } from "./handlers/lifecycle.handler";
import { recordPlaystyleSkillUse, refreshPresenceAppearance } from "./appearance.util";
import { playstyleKeyForSkillMessage } from "../shared/keeperAppearance";
import { BASE_KEEPER_ID } from "../shared/keeperBase";



function startSpawnImmunityIfNeeded(
  entry: PresenceEntry | undefined,
  userId: number,
  services: HandlerServices
): void {
  if (!entry || entry.invulnerableUntil < SPAWN_IMMUNITY_UNTIL_FIRST_ACTION) return;
  const now = Date.now();
  entry.invulnerableUntil = now + SPAWN_IMMUNITY_AFTER_ACTION_MS;
  services.presence.setEntry(userId, entry);
  services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
}

/**
 * Handles all WebSocket message types from the game client.
 * Each branch corresponds to message.type.
 * Dependencies are injected once via the constructor (server/container.ts).
 */
export class MessageHandlerService {
  private readonly services: HandlerServices;
  private readonly combatHandler: CombatHandler;
  private readonly skillsHandler: SkillsHandler;
  private readonly travelHandler: TravelHandler;
  private readonly questWsHandler: QuestWsHandler;
  private readonly socialHandler: SocialHandler;
  private readonly lifecycleHandler: LifecycleHandler;

  constructor(
    presence: PresenceService,
    sectorService: SectorService,
    broadcast: BroadcastService,
    chat: ChatService,
    player: PlayerService,
    quest: QuestService,
    tournament: TournamentService,
    db: DbService
  ) {
    this.services = { presence, sectorService, broadcast, chat, player, quest, tournament, db };
    this.combatHandler = new CombatHandler(this.services);
    this.skillsHandler = new SkillsHandler(this.services);
    this.travelHandler = new TravelHandler(this.services);
    this.questWsHandler = new QuestWsHandler(this.services);
    this.socialHandler = new SocialHandler(this.services);
    this.lifecycleHandler = new LifecycleHandler(this.services);
  }

  async handle(
    user: ResolvedUser,
    message: Record<string, unknown>,
    socket: GameSocket
  ): Promise<void> {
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

  private handleTutorialComplete(user: ResolvedUser, message: Record<string, unknown>, services: HandlerServices): void {
    const entry = services.presence.getEntry(user.id);
    if (!entry) return;
    const durationMs = Math.min(15000, Math.max(5000, Number(message.durationMs) || 10000));
    entry.invulnerableUntil = Date.now() + durationMs;
    services.presence.setEntry(user.id, entry);
    if (entry.sectorId) services.broadcast.broadcastPresence(entry.sectorId, services.presence);
    services.broadcast.sendSelfUpdate(user.id, { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil }, services.presence);
  }

  private async handleUpdate(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: HandlerServices
  ): Promise<void> {
    const next = services.presence.getEntry(user.id);
    if (!next) return;

    startSpawnImmunityIfNeeded(next, user.id, services);
    const newX = Number.isFinite(Number(message.x)) ? Number(message.x) : next.x;
    const newY = Number.isFinite(Number(message.y)) ? Number(message.y) : next.y;
    const moved = newX !== next.x || newY !== next.y;
    if (moved) startSpawnImmunityIfNeeded(next, user.id, services);

    next.x = newX;
    next.y = newY;
    next.rotation = Number.isFinite(Number(message.rotation)) ? Number(message.rotation) : next.rotation;
    next.shipChoice = BASE_KEEPER_ID;
    const level = Number(message.level);
    const health = Number(message.health);
    const maxHealth = Number(message.maxHealth);
    const firingAt = message.firingAt == null ? null : Number(message.firingAt ?? 0);
    if (Number.isFinite(health) && health >= 0) next.health = health;
    if (Number.isFinite(maxHealth) && maxHealth > 0) next.maxHealth = maxHealth;
    if (Number.isFinite(level) && level > 0) next.level = level;
    next.firingAt = Number.isFinite(firingAt) ? firingAt : null;
    next.updatedAt = Date.now();
    services.presence.setEntry(user.id, next);
    if (next.sectorId) services.broadcast.broadcastPresence(next.sectorId, services.presence);

    const now = Date.now();
    if (now - next.lastSavedAt > 2000) {
      next.lastSavedAt = now;
      void services.player.savePlayerPosition(next, services.db);
    }
  }





  private async handlePickupCollect(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: HandlerServices
  ): Promise<void> {
    const pickupId = Number(message.pickupId);
    const entry = services.presence.getEntry(user.id);
    if (entry) startSpawnImmunityIfNeeded(entry, user.id, services);
    const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
    if (!sector) return;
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
        } catch (err) {
          console.error("Failed to grant token pickup:", err);
        }
      } else if (pickup.resource !== "tokens") {
        setTimeout(() => {
          services.sectorService.spawnPickupPublic(
            sector,
            pickup.resource,
            randBetween(100, sector.config.width - 100),
            randBetween(100, sector.config.height - 100)
          );
          services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }, PICKUP_RESPAWN_MS);
      }
      services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
    }
  }

  private noteSkillPlaystyle(
    user: ResolvedUser,
    messageType: string,
    services: HandlerServices
  ): void {
    const key = playstyleKeyForSkillMessage(messageType);
    if (!key) return;
    void recordPlaystyleSkillUse(services, user.id, key, true);
  }











  private handleAsteroidDestroy(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: HandlerServices
  ): void {
    const asteroidId = Number(message.asteroidId);
    const entry = services.presence.getEntry(user.id);
    const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
    if (sector && sector.world.asteroids.delete(asteroidId)) {
      services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
    }
  }










}
