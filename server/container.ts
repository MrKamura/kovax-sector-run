/**
 * Plain service container for the game server (no DI framework).
 * All services are constructed once, in dependency order, in `createGameServices()`
 * and shared by the gateway, the world tick and the message handler.
 */
import { DbService } from "./game/game/db.service";
import { PresenceService } from "./game/game/presence.service";
import { SectorService } from "./game/game/sector.service";
import { BroadcastService } from "./game/game/broadcast.service";
import { ChatService } from "./game/game/chat.service";
import { PlayerService } from "./game/game/player.service";
import { QuestService } from "./game/game/quest.service";
import { TournamentService } from "./game/game/tournament.service";
import { MessageHandlerService } from "./game/game/message-handler.service";
import { AchievementService } from "./game/game/achievement.service";
import { LoginStreakService } from "./game/game/login-streak.service";
import { OfflineProgressService } from "./game/game/offline-progress.service";
import { PushService } from "./game/game/push.service";
import { BaseService } from "./game/game/base.service";
import { DevAiBotsManager } from "./game/dev-ai-bots";

export interface GameServices {
  db: DbService;
  presence: PresenceService;
  sectorService: SectorService;
  broadcast: BroadcastService;
  chat: ChatService;
  player: PlayerService;
  quest: QuestService;
  tournament: TournamentService;
  messageHandler: MessageHandlerService;
  achievements: AchievementService;
  loginStreak: LoginStreakService;
  offlineProgress: OfflineProgressService;
  push: PushService;
  base: BaseService;
  devAiBots: DevAiBotsManager;
}

export function createGameServices(port = Number(process.env.PORT || 3000)): GameServices {
  const db = new DbService();
  const presence = new PresenceService();
  const sectorService = new SectorService(presence, db);
  const broadcast = new BroadcastService(presence, sectorService);
  const chat = new ChatService(db);
  const player = new PlayerService(db, broadcast);
  const quest = new QuestService(db, player);
  const tournament = new TournamentService(db);
  const messageHandler = new MessageHandlerService(
    presence,
    sectorService,
    broadcast,
    chat,
    player,
    quest,
    tournament,
    db
  );
  const achievements = new AchievementService(db);
  const loginStreak = new LoginStreakService(db);
  const offlineProgress = new OfflineProgressService(db);
  const push = new PushService(db);
  const base = new BaseService(db);
  const devAiBots = new DevAiBotsManager(port);
  return {
    db,
    presence,
    sectorService,
    broadcast,
    chat,
    player,
    quest,
    tournament,
    messageHandler,
    achievements,
    loginStreak,
    offlineProgress,
    push,
    base,
    devAiBots,
  };
}