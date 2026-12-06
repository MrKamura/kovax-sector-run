import type { IncomingMessage, ServerResponse } from "http";
import type { RestAuth, RestContext } from "../router";
import { readJsonBody, sendJson } from "../http";

type Handler = (
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
) => Promise<void>;

const requireAdmin = (res: ServerResponse, auth: RestAuth | null): boolean => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return false;
  }
  if (!auth.user.isAdmin) {
    sendJson(res, 403, { error: "Admin access required." });
    return false;
  }
  return true;
};

export const handleDevBotsGet: Handler = async (_req, res, _ctx, auth) => {
  if (!requireAdmin(res, auth)) return;
  sendJson(res, 200, { bots: _ctx.devAiBots.getStatus() });
};

export const handleDevBotsStart: Handler = async (req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;

  const body = (await readJsonBody(req)) as { count?: unknown } | null;
  try {
    const bots = ctx.devAiBots.start(body?.count === undefined ? undefined : Number(body.count));
    sendJson(res, 200, { ok: true, bots });
  } catch (error) {
    sendJson(res, 400, {
      error: error instanceof Error ? error.message : "Failed to start AI bots.",
    });
  }
};

export const handleDevBotsStop: Handler = async (_req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;
  sendJson(res, 200, { ok: true, bots: ctx.devAiBots.stop() });
};

export const handleDevBotsRestart: Handler = async (req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;

  const body = (await readJsonBody(req)) as { count?: unknown } | null;
  try {
    const bots = ctx.devAiBots.restart(body?.count === undefined ? undefined : Number(body.count));
    sendJson(res, 200, { ok: true, bots });
  } catch (error) {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : "Failed to restart AI bots.",
    });
  }
};