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
