import type { IncomingMessage, ServerResponse } from "http";
import type { RestAuth, RestContext } from "../router";
import { readJsonBody, sendJson } from "../http";

type Handler = (
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
) => Promise<void>;

export const handleAchievementsList: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const achievements = await ctx.achievements.getAchievementsWithProgress(auth.user.id);
    sendJson(res, 200, achievements);
  } catch (err) {
    console.error("[retention] achievements list failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleAchievementClaim: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const body = (await readJsonBody(req)) as { key?: unknown } | null;
    const key = body?.key;
    if (!key || typeof key !== "string") {
      sendJson(res, 400, { error: "Missing or invalid 'key'." });
      return;
    }
    const result = await ctx.achievements.claimReward(auth.user.id, key);
    sendJson(res, 200, result);
  } catch (err) {
    console.error("[retention] achievement claim failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleLoginStreakGet: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const info = await ctx.loginStreak.getStreakInfo(auth.user.id);
    sendJson(res, 200, info);
  } catch (err) {
    console.error("[retention] login streak get failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleLoginStreakClaim: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const result = await ctx.loginStreak.processLogin(auth.user.id);
    sendJson(res, 200, result);
  } catch (err) {
    console.error("[retention] login streak claim failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleLoginStreakFreeze: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const result = await ctx.loginStreak.freezeStreak(auth.user.id);
    sendJson(res, 200, result);
  } catch (err) {
    console.error("[retention] login streak freeze failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleOfflineProgressPreview: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const preview = await ctx.offlineProgress.calculatePreview(auth.user.id);
    sendJson(res, 200, preview);
  } catch (err) {
    console.error("[retention] offline progress preview failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};

export const handleOfflineProgressClaim: Handler = async (req, res, ctx, auth) => {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found." });
    return;
  }
  try {
    const result = await ctx.offlineProgress.calculateAndAward(auth.user.id);
    sendJson(res, 200, result);
  } catch (err) {
    console.error("[retention] offline progress claim failed:", err);
    sendJson(res, 500, { error: "Internal server error." });
  }
};