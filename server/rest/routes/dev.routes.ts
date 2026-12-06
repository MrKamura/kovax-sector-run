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

export const handleDevBotsGet: Handler = async (_req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;
  
  // Get bot status
  const status = ctx.devAiBots.getStatus();
  
  // Get bot details from DB (level, sector, mutations)
  const botEmails = ['bot1@kovax.local', 'bot2@kovax.local', 'bot3@kovax.local'];
  const bots: Array<{
    email: string;
    nickname: string | null;
    level: number;
    sectorId: string | null;
    health: number;
    maxHealth: number;
    tokens: number;
    purchasedSkills: string[];
  }> = [];
  
  for (const email of botEmails) {
    try {
      const userResult = await ctx.db.pool.query(
        'SELECT id, nickname FROM users WHERE email = $1',
        [email]
      );
      if (userResult.rows.length === 0) continue;
      
      const user = userResult.rows[0];
      const playerResult = await ctx.db.pool.query(
        'SELECT level, "sectorId", health, "maxHealth", resources, mutations FROM players WHERE "userId" = $1',
        [user.id]
      );
      
      if (playerResult.rows.length === 0) continue;
      
      const player = playerResult.rows[0];
      const resources = player.resources ?? { tokens: 0 };
      const mutations = player.mutations ?? { purchasedSkills: [] };
      
      bots.push({
        email,
        nickname: user.nickname,
        level: player.level ?? 1,
        sectorId: player.sectorId ?? null,
        health: player.health ?? 100,
        maxHealth: player.maxHealth ?? 100,
        tokens: Number(resources.tokens ?? 0),
        purchasedSkills: mutations.purchasedSkills ?? [],
      });
    } catch (error) {
      console.error(`Failed to load bot ${email}:`, error);
    }
  }
  
  sendJson(res, 200, { bots: status, details: bots });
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

export const handleDevBotMove: Handler = async (req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;

  const body = (await readJsonBody(req)) as { email?: unknown; sectorId?: unknown } | null;
  const email = String(body?.email ?? '').trim();
  const sectorId = String(body?.sectorId ?? '').trim();

  if (!email || !sectorId) {
    sendJson(res, 400, { error: 'Email and sectorId are required.' });
    return;
  }

  try {
    // Find user by email
    const userResult = await ctx.db.pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );
    if (userResult.rows.length === 0) {
      sendJson(res, 404, { error: 'Bot not found.' });
      return;
    }

    const userId = userResult.rows[0].id;

    // Update player's sector in DB
    await ctx.db.pool.query(
      'UPDATE players SET "sectorId" = $1 WHERE "userId" = $2',
      [sectorId, userId]
    );

    // Update presence in memory (if bot is connected)
    const presenceEntry = ctx.presence.getEntry(userId);
    if (presenceEntry) {
      presenceEntry.sectorId = sectorId;
      presenceEntry.updatedAt = Date.now();
      ctx.presence.setEntry(userId, presenceEntry);
      
      // Broadcast updated presence to the sector
      ctx.broadcast.broadcastPresence(sectorId, ctx.presence);
    }

    // Send force_move message to bot's WebSocket if connected
    const sockets = ctx.presence.getSockets(userId);
    if (sockets && sockets.size > 0) {
      const message = JSON.stringify({ type: 'force_move', sectorId });
      for (const socket of sockets) {
        if (socket.readyState === 1) { // WebSocket.OPEN
          socket.send(message);
        }
      }
    }

    sendJson(res, 200, { ok: true, message: `Bot ${email} moved to sector ${sectorId}` });
  } catch (error) {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : 'Failed to move bot.',
    });
  }
};

export const handleDevSaveAppearance: Handler = async (req, res, ctx, auth) => {
  if (!requireAdmin(res, auth)) return;

  const body = (await readJsonBody(req)) as { appearance?: unknown } | null;
  const appearance = body?.appearance;

  if (!appearance || typeof appearance !== 'object') {
    sendJson(res, 400, { error: 'appearance object is required.' });
    return;
  }

  try {
    // Get the current user's player record
    const user = auth?.user;
    if (!user || user.id == null) {
      sendJson(res, 401, { error: 'Unauthorized.' });
      return;
    }
    
    const player = await ctx.db.getPlayerByUserId(user.id);
    if (!player) {
      sendJson(res, 404, { error: 'Player not found.' });
      return;
    }

    // Save appearance to DB
    await ctx.db.updatePlayer(user.id, { appearance });

    // Update presence in memory if player is online
    const presenceEntry = ctx.presence.getEntry(user.id);
    if (presenceEntry) {
      presenceEntry.appearance = appearance as any;
      presenceEntry.updatedAt = Date.now();
      ctx.presence.setEntry(user.id, presenceEntry);
      
      // Broadcast updated presence to the sector
      if (presenceEntry.sectorId) {
        ctx.broadcast.broadcastPresence(presenceEntry.sectorId, ctx.presence);
      }
    }

    sendJson(res, 200, { ok: true, message: 'Appearance saved successfully.' });
  } catch (error) {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : 'Failed to save appearance.',
    });
  }
};