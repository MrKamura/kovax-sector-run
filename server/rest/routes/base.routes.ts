import type { IncomingMessage, ServerResponse } from "http";
import type { RestContext, RestAuth } from "../router";
import { sendJson, readJsonBody } from "../http";

/** GET /api/base — get current user's base info */
export async function handleBaseGet(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found" });
    return;
  }

  try {
    await ctx.base.completeUpgrades(auth.user.id);
    const baseInfo = await ctx.base.getBaseInfo(auth.user.id);
    sendJson(res, 200, baseInfo);
  } catch (err) {
    console.error("[base] get error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}

/** POST /api/base/upgrade — upgrade base level */
export async function handleBaseUpgrade(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found" });
    return;
  }

  try {
    const result = await ctx.base.upgradeBase(auth.user.id);
    if (!result.success) {
      sendJson(res, 400, { error: result.error });
      return;
    }

    const baseInfo = await ctx.base.getBaseInfo(auth.user.id);
    sendJson(res, 200, baseInfo);
  } catch (err) {
    console.error("[base] upgrade error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}

/** POST /api/base/module/upgrade — start upgrading a module */
export async function handleBaseModuleUpgrade(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found" });
    return;
  }

  try {
    const body = await readJsonBody(req) as { moduleKey?: string };
    if (!body?.moduleKey) {
      sendJson(res, 400, { error: "Missing moduleKey" });
      return;
    }

    const result = await ctx.base.upgradeModule(auth.user.id, body.moduleKey);
    if (!result.success) {
      sendJson(res, 400, { error: result.error });
      return;
    }

    const baseInfo = await ctx.base.getBaseInfo(auth.user.id);
    sendJson(res, 200, baseInfo);
  } catch (err) {
    console.error("[base] module upgrade error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}

/** GET /api/base/view/:userId — view another user's base */
export async function handleBaseView(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }
  if (!auth.user.id) {
    sendJson(res, 500, { error: "User ID not found" });
    return;
  }

  try {
    const url = new URL(req.url || "", `http://${req.headers.host}`);
    const pathParts = url.pathname.split("/");
    const targetUserId = parseInt(pathParts[pathParts.length - 1], 10);

    if (isNaN(targetUserId)) {
      sendJson(res, 400, { error: "Invalid user ID" });
      return;
    }

    const baseInfo = await ctx.base.viewBase(targetUserId);
    if (!baseInfo) {
      sendJson(res, 404, { error: "User not found" });
      return;
    }

    sendJson(res, 200, baseInfo);
  } catch (err) {
    console.error("[base] view error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}