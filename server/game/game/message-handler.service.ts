import type { GameSocket } from "./types";
import type { ResolvedUser } from "./db.service";
import type { PresenceService } from "./presence.service";
import type { SectorService } from "./sector.service";
import type { BroadcastService } from "./broadcast.service";
import type { ChatService } from "./chat.service";
import type { PlayerService } from "./player.service";
import type { QuestService } from "./quest.service";
import type { TournamentService } from "./tournament.service";
import type { DbService } from "./db.service";
import type { HandlerServices } from "./handlers/types";
import { QuestWsHandler } from "./handlers/quest-ws.handler";
import { CombatHandler } from "./handlers/combat.handler";
import { SkillsHandler } from "./handlers/skills.handler";
import { TravelHandler } from "./handlers/travel.handler";
import { SocialHandler } from "./handlers/social.handler";
import { LifecycleHandler } from "./handlers/lifecycle.handler";
import { WorldInteractHandler } from "./handlers/world-interact.handler";

/**
 * Thin WebSocket message router. Domain logic lives in handlers/*.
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
  private readonly worldInteractHandler: WorldInteractHandler;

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
    this.worldInteractHandler = new WorldInteractHandler(this.services);
  }

  async handle(
    user: ResolvedUser,
    message: Record<string, unknown>,
    socket: GameSocket
  ): Promise<void> {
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
    if (
      message.type === "skill_immunity" ||
      message.type === "skill_healing" ||
      message.type === "skill_fury" ||
      message.type === "skill_gravity_pit" ||
      message.type === "skill_teleport"
    ) {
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
    if (
      message.type === "chat_message" ||
      message.type === "chat_history_request" ||
      message.type === "tournament_leaderboard" ||
      message.type === "request_exit"
    ) {
      this.socialHandler.handle(user, message, socket, services);
      return;
    }
    if (message.type === "disconnect") {
      socket.close(1000);
      return;
    }
    if (message.type === "tutorial_complete") {
      await this.lifecycleHandler.handleTutorialComplete(user, message, services);
    }
  }
}
