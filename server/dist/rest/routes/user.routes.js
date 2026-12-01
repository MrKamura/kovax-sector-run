"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleShip = exports.handleSettings = exports.handleNickname = void 0;
const playerRepo_1 = require("../playerRepo");
const http_1 = require("../http");
const keeperBase_1 = require("../../game/shared/keeperBase");
const appearance_util_1 = require("../../game/game/appearance.util");
const publicUser = (user) => ({
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    shipChoice: user.shipChoice,
});
const handleNickname = async (req, res, ctx, auth) => {
    if (!auth) {
        (0, http_1.sendJson)(res, 401, { error: "Unauthorized." });
        return;
    }
    const user = auth.user;
    const body = (await (0, http_1.readJsonBody)(req));
    const nickname = String(body?.nickname ?? "").trim();
    if (!nickname || nickname.length < 3) {
        (0, http_1.sendJson)(res, 400, { error: "Nickname too short." });
        return;
    }
    if (!user.id) {
        (0, http_1.sendJson)(res, 500, { error: "User ID not found." });
        return;
    }
    const nickCheck = await ctx.db.pool.query(`SELECT id FROM users WHERE nickname = $1 AND id <> $2 LIMIT 1`, [nickname, user.id]);
    if (nickCheck.rows.length > 0) {
        (0, http_1.sendJson)(res, 409, { error: "Ник уже занят." });
        return;
    }
    const updates = { nickname };
    if (user.shipChoice !== keeperBase_1.BASE_KEEPER_ID) {
        updates.shipChoice = keeperBase_1.BASE_KEEPER_ID;
        user.shipChoice = keeperBase_1.BASE_KEEPER_ID;
    }
    await ctx.db.updateUser(user.id, updates);
    user.nickname = nickname;
    (0, http_1.sendJson)(res, 200, { user: publicUser(user) });
};
exports.handleNickname = handleNickname;
const handleSettings = async (req, res, ctx, auth) => {
    if (!auth) {
        (0, http_1.sendJson)(res, 401, { error: "Unauthorized." });
        return;
    }
    const user = auth.user;
    const body = (await (0, http_1.readJsonBody)(req));
    const musicVolumeRaw = body?.musicVolume;
    const sfxVolumeRaw = body?.sfxVolume;
    const chatPositionRaw = body?.chatPosition;
    const chatSizeRaw = body?.chatSize;
    const chatOpacityRaw = body?.chatOpacity;
    const nextMusic = musicVolumeRaw == null ? null : Math.max(0, Math.min(1, Number(musicVolumeRaw) || 0));
    const nextSfx = sfxVolumeRaw == null ? null : Math.max(0, Math.min(1, Number(sfxVolumeRaw) || 0));
    if (nextMusic == null && nextSfx == null && chatPositionRaw == null && chatSizeRaw == null && chatOpacityRaw == null) {
        (0, http_1.sendJson)(res, 400, { error: "No settings provided." });
        return;
    }
    const updates = {};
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
    await ctx.db.updateUser(user.id, updates);
    (0, http_1.sendJson)(res, 200, {
        user: {
            id: user.id,
            email: user.email,
            nickname: user.nickname,
            shipChoice: user.shipChoice,
            musicVolume: Number(user.musicVolume ?? 0.45),
            sfxVolume: Number(user.sfxVolume ?? 0.55),
        },
    });
};
exports.handleSettings = handleSettings;
/** Ship choice is locked to base keeper — no client swaps. */
const handleShip = async (_req, res, ctx, auth) => {
    if (!auth) {
        (0, http_1.sendJson)(res, 401, { error: "Unauthorized." });
        return;
    }
    const user = auth.user;
    if (!user.id) {
        (0, http_1.sendJson)(res, 500, { error: "User ID not found." });
        return;
    }
    await (0, playerRepo_1.getOrCreatePlayer)(ctx.db, user.id, keeperBase_1.BASE_KEEPER_ID);
    if (user.shipChoice !== keeperBase_1.BASE_KEEPER_ID) {
        await ctx.db.updateUser(user.id, { shipChoice: keeperBase_1.BASE_KEEPER_ID });
        user.shipChoice = keeperBase_1.BASE_KEEPER_ID;
        const entry = ctx.presence?.getEntry(user.id);
        if (entry) {
            entry.shipChoice = keeperBase_1.BASE_KEEPER_ID;
            entry.updatedAt = Date.now();
            ctx.presence.setEntry(user.id, entry);
            if (entry.sectorId) {
                ctx.broadcast.broadcastPresence(entry.sectorId, ctx.presence);
            }
        }
        void (0, appearance_util_1.refreshPresenceAppearance)(ctx, user.id);
    }
    (0, http_1.sendJson)(res, 403, {
        error: "Keeper choice is locked.",
        user: publicUser(user),
    });
};
exports.handleShip = handleShip;
