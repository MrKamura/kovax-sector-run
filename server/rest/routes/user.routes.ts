import type { IncomingMessage, ServerResponse } from "http";
import type { RestAuth, RestContext } from "../router";
import { getOrCreatePlayer } from "../playerRepo";
import { readJsonBody, sendJson } from "../http";
import { BASE_KEEPER_ID } from "../../game/shared/keeperBase";
import { refreshPresenceAppearance } from "../../game/game/appearance.util";

type Handler = (
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
) => Promise<void>;

const publicUser = (user: {
  id?: number;
  email: string;
  nickname: string | null;
  shipChoice: string | null;
  isAdmin?: boolean;
}) => ({
  id: user.id,
  email: user.email,
  nickname: user.nickname,
  shipChoice: user.shipChoice,
  isAdmin: user.isAdmin ?? false,
});

export const handleNickname: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  const user = auth.user;
  // DEBUG: log auth.user to see if isAdmin is present
  console.log('[handleNickname] auth.user:', { id: user.id, email: user.email, isAdmin: user.isAdmin });
  const body = (await readJsonBody(req)) as { nickname?: unknown } | null;
  const nickname = String(body?.nickname ?? "").trim();
  if (!nickname || nickname.length < 3) {
    sendJson(res, 400, { error: "Nickname too short." });
    return;
  }
  if (!user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  const nickCheck = await ctx.db.pool.query(
    `SELECT id FROM users WHERE nickname = $1 AND id <> $2 LIMIT 1`,
    [nickname, user.id]
  );
  if (nickCheck.rows.length > 0) {
    sendJson(res, 409, { error: "Ник уже занят." });
    return;
  }
  const updates: { nickname: string; shipChoice?: string } = { nickname };
  if (user.shipChoice !== BASE_KEEPER_ID) {
    updates.shipChoice = BASE_KEEPER_ID;
    user.shipChoice = BASE_KEEPER_ID;
  }
  await ctx.db.updateUser(user.id, updates);
  user.nickname = nickname;
  sendJson(res, 200, { user: publicUser(user) });
};

export const handleSettings: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  const user = auth.user;
  // DEBUG: log auth.user to see if isAdmin is present
  console.log('[handleSettings] auth.user:', { id: user.id, email: user.email, isAdmin: user.isAdmin });
  const body = (await readJsonBody(req)) as {
    musicVolume?: unknown;
    sfxVolume?: unknown;
    chatPosition?: { x?: unknown; y?: unknown } | null;
    chatSize?: { width?: unknown; height?: unknown } | null;
    chatOpacity?: unknown;
  } | null;
  const musicVolumeRaw = body?.musicVolume;
  const sfxVolumeRaw = body?.sfxVolume;
  const chatPositionRaw = body?.chatPosition;
  const chatSizeRaw = body?.chatSize;
  const chatOpacityRaw = body?.chatOpacity;

  const nextMusic =
    musicVolumeRaw == null ? null : Math.max(0, Math.min(1, Number(musicVolumeRaw) || 0));
  const nextSfx =
    sfxVolumeRaw == null ? null : Math.max(0, Math.min(1, Number(sfxVolumeRaw) || 0));

  if (nextMusic == null && nextSfx == null && chatPositionRaw == null && chatSizeRaw == null && chatOpacityRaw == null) {
    sendJson(res, 400, { error: "No settings provided." });
    return;
  }

  const updates: {
    musicVolume?: number;
    sfxVolume?: number;
    chatPositionX?: number | null;
    chatPositionY?: number | null;
    chatWidth?: number | null;
    chatHeight?: number | null;
    chatOpacity?: number | null;
  } = {};

  if (nextMusic != null) {
    updates.musicVolume = nextMusic;
    user.musicVolume = nextMusic;
  }
  if (nextSfx != null) {
    updates.sfxVolume = nextSfx;
    user.sfxVolume = nextSfx;
  }
  if (chatPositionRaw != null) {
    const x = Number(chatPositionRaw.x);
    const y = Number(chatPositionRaw.y);
    if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0) {
      updates.chatPositionX = Math.round(x);
      updates.chatPositionY = Math.round(y);
      user.chatPositionX = updates.chatPositionX;
      user.chatPositionY = updates.chatPositionY;
    }
  }
  if (chatSizeRaw != null) {
    const width = Number(chatSizeRaw.width);
    const height = Number(chatSizeRaw.height);
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      updates.chatWidth = Math.round(width);
      updates.chatHeight = Math.round(height);
      user.chatWidth = updates.chatWidth;
      user.chatHeight = updates.chatHeight;
    }
  }
  if (chatOpacityRaw != null) {
    const opacity = Number(chatOpacityRaw);
    if (Number.isFinite(opacity) && opacity >= 0 && opacity <= 1) {
      updates.chatOpacity = opacity;
      user.chatOpacity = opacity;
    }
  }
  if (!user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }

  await ctx.db.updateUser(user.id, updates);

  sendJson(res, 200, {
    user: {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      shipChoice: user.shipChoice,
      musicVolume: Number(user.musicVolume ?? 0.45),
      sfxVolume: Number(user.sfxVolume ?? 0.55),
      isAdmin: user.isAdmin ?? false,
    },
  });
};

/** Ship choice is locked to base keeper — no client swaps. */
export const handleShip: Handler = async (_req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  const user = auth.user;
  if (!user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }

  await getOrCreatePlayer(ctx.db, user.id, BASE_KEEPER_ID);

  if (user.shipChoice !== BASE_KEEPER_ID) {
    await ctx.db.updateUser(user.id, { shipChoice: BASE_KEEPER_ID });
    user.shipChoice = BASE_KEEPER_ID;
    const entry = ctx.presence?.getEntry(user.id);
    if (entry) {
      entry.shipChoice = BASE_KEEPER_ID;
      entry.updatedAt = Date.now();
      ctx.presence.setEntry(user.id, entry);
      if (entry.sectorId) {
        ctx.broadcast.broadcastPresence(entry.sectorId, ctx.presence);
      }
    }
    void refreshPresenceAppearance(ctx, user.id);
  }

  sendJson(res, 403, {
    error: "Keeper choice is locked.",
    user: publicUser(user),
  });
};
