import type { PresenceService } from "../presence.service";
import type { SectorService } from "../sector.service";
import type { BroadcastService } from "../broadcast.service";
import type { ChatService } from "../chat.service";
import type { PlayerService } from "../player.service";
import type { QuestService } from "../quest.service";
import type { TournamentService } from "../tournament.service";
import type { DbService } from "../db.service";

export interface HandlerServices {
  presence: PresenceService;
  sectorService: SectorService;
  broadcast: BroadcastService;
  chat: ChatService;
  player: PlayerService;
  quest: QuestService;
  tournament: TournamentService;
  db: DbService;
}

/** Narrow port types — each handler declares only the services it actually uses. */
export type SkillsHandlerPorts = Pick<HandlerServices, "presence" | "broadcast" | "sectorService" | "db">;
export type TravelHandlerPorts = Pick<HandlerServices, "presence" | "sectorService" | "broadcast" | "quest" | "chat" | "db">;
export type SocialHandlerPorts = Pick<HandlerServices, "presence" | "broadcast" | "chat" | "db" | "tournament" | "player">;
export type QuestWsHandlerPorts = Pick<HandlerServices, "presence" | "sectorService" | "quest" | "broadcast" | "db">;
export type WorldInteractHandlerPorts = Pick<HandlerServices, "presence" | "sectorService" | "broadcast" | "db">;
export type CombatHandlerPorts = HandlerServices;
export type LifecycleHandlerPorts = HandlerServices;
