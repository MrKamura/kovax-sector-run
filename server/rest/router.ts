import type { IncomingMessage, ServerResponse } from "http";
import type { GameServices } from "../container";
import type { UserModel } from "../game/models";
import { getUserFromSession } from "./auth";
import { sendJson } from "./http";
import {
  handleChangePassword,
  handleLogin,
  handleLogout,
  handleMe,
  handleRegister,
} from "./routes/auth.routes";
import { handleNickname, handleSettings, handleShip } from "./routes/user.routes";
import {
  handleCollect,
  handleConsumeEnergy,
  handleCraft,
  handleDamagePlayer,
  handlePlayerGet,
  handleUpgradeShelter,
} from "./routes/player.routes";
import { handleMutation, handleSkills } from "./routes/skill.routes";
import {
  handleAchievementsList,
  handleAchievementClaim,
  handleLoginStreakGet,
  handleLoginStreakClaim,
  handleLoginStreakFreeze,
  handleOfflineProgressPreview,
  handleOfflineProgressClaim,
} from "./routes/retention.routes";
import {
  handleDevBotsGet,
  handleDevBotsRestart,
  handleDevBotsStart,
  handleDevBotsStop,
  handleDevBotMove,
  handleDevSaveAppearance,
} from "./routes/dev.routes";
import {
  handlePushSubscribe,
  handlePushUnsubscribe,
  handlePushVapidKey,
  handlePushTest,
} from "./routes/push.routes";
import {
  handleBaseGet,
  handleBaseUpgrade,
  handleBaseModuleUpgrade,
  handleBaseView,
} from "./routes/base.routes";

/** Full game services (bootstrap passes createGameServices()). */
export type RestContext = GameServices;

/** Authenticated session for a REST request (null when unauthenticated). */
export type RestAuth = { user: UserModel; token: string };

type RouteHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
) => Promise<void>;

type Route = { path: string; method: string; handler: RouteHandler };

const ROUTES: Route[] = [
  { path: "/api/auth/login", method: "POST", handler: handleLogin },
  { path: "/api/auth/register", method: "POST", handler: handleRegister },
  { path: "/api/auth/logout", method: "POST", handler: handleLogout },
  { path: "/api/auth/me", method: "GET", handler: handleMe },
  { path: "/api/auth/change-password", method: "POST", handler: handleChangePassword },
  { path: "/api/player", method: "GET", handler: handlePlayerGet },
  { path: "/api/collect", method: "POST", handler: handleCollect },
  { path: "/api/consume-energy", method: "POST", handler: handleConsumeEnergy },
  { path: "/api/craft", method: "POST", handler: handleCraft },
  { path: "/api/damage-player", method: "POST", handler: handleDamagePlayer },
  { path: "/api/upgrade-shelter", method: "POST", handler: handleUpgradeShelter },
  { path: "/api/mutation", method: "GET", handler: handleMutation },
  { path: "/api/mutation", method: "POST", handler: handleMutation },
  { path: "/api/skills", method: "POST", handler: handleSkills },
  { path: "/api/skills", method: "PUT", handler: handleSkills },
  { path: "/api/user/nickname", method: "POST", handler: handleNickname },
  { path: "/api/user/settings", method: "POST", handler: handleSettings },
  { path: "/api/user/ship", method: "POST", handler: handleShip },
  { path: "/api/achievements", method: "GET", handler: handleAchievementsList },
  { path: "/api/achievements/claim", method: "POST", handler: handleAchievementClaim },
  { path: "/api/login-streak", method: "GET", handler: handleLoginStreakGet },
  { path: "/api/login-streak/claim", method: "POST", handler: handleLoginStreakClaim },
  { path: "/api/login-streak/freeze", method: "POST", handler: handleLoginStreakFreeze },
  { path: "/api/offline-progress", method: "GET", handler: handleOfflineProgressPreview },
  { path: "/api/offline-progress/claim", method: "POST", handler: handleOfflineProgressClaim },
  { path: "/api/dev/bots", method: "GET", handler: handleDevBotsGet },
  { path: "/api/dev/bots/start", method: "POST", handler: handleDevBotsStart },
  { path: "/api/dev/bots/stop", method: "POST", handler: handleDevBotsStop },
  { path: "/api/dev/bots/restart", method: "POST", handler: handleDevBotsRestart },
  { path: "/api/dev/bots/move", method: "POST", handler: handleDevBotMove },
  { path: "/api/dev/keeper/appearance", method: "POST", handler: handleDevSaveAppearance },
  { path: "/api/push/subscribe", method: "POST", handler: handlePushSubscribe },
  { path: "/api/push/subscribe", method: "DELETE", handler: handlePushUnsubscribe },
  { path: "/api/push/vapid-key", method: "GET", handler: handlePushVapidKey },
  { path: "/api/push/test", method: "POST", handler: handlePushTest },
  { path: "/api/base", method: "GET", handler: handleBaseGet },
  { path: "/api/base/upgrade", method: "POST", handler: handleBaseUpgrade },
  { path: "/api/base/module/upgrade", method: "POST", handler: handleBaseModuleUpgrade },
  { path: "/api/base/view", method: "GET", handler: handleBaseView },
];

const resolveAuth = async (
  ctx: RestContext,
  req: IncomingMessage
): Promise<RestAuth | null> => {
  const token = ctx.db.parseCookies(req.headers.cookie).session;
  if (!token) {
    return null;
  }
  const user = await getUserFromSession(ctx.db, token);
  return user ? { user, token } : null;
};

/** Plain HTTP router for the game REST API (`/api/*`), served before the client UI. */
export const createRestRouter =
  (ctx: RestContext) =>
  async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const path = (req.url ?? "/").split("?")[0];
    const method = (req.method ?? "GET").toUpperCase();
    try {
      const route = ROUTES.find((r) => r.path === path && r.method === method);
      if (!route) {
        sendJson(res, 404, { error: "Not found." });
        return;
      }
      const auth = await resolveAuth(ctx, req);
      await route.handler(req, res, ctx, auth);
    } catch (err) {
      console.error(`[rest] ${method} ${path} failed:`, err);
      sendJson(res, 500, { error: "Internal server error." });
    }
  };
