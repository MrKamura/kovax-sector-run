import type { IncomingMessage, ServerResponse } from "http";
import type { RestContext, RestAuth } from "../router";
import { sendJson, readJsonBody } from "../http";

/** POST /api/push/subscribe — save push subscription */
export async function handlePushSubscribe(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }

  try {
    const body = await readJsonBody(req) as {
      subscription?: {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
    };

    if (!body?.subscription?.endpoint || !body.subscription.keys?.p256dh || !body.subscription.keys?.auth) {
      sendJson(res, 400, { error: "Invalid subscription data" });
      return;
    }

    if (!auth.user.id) {
      sendJson(res, 500, { error: "User ID not found" });
      return;
    }

    await ctx.push.saveSubscription(
      auth.user.id,
      {
        endpoint: body.subscription.endpoint,
        keys: {
          p256dh: body.subscription.keys.p256dh,
          auth: body.subscription.keys.auth,
        },
      },
      req.headers["user-agent"] || undefined
    );

    sendJson(res, 200, { success: true });
  } catch (err) {
    console.error("[push] subscribe error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}

/** DELETE /api/push/subscribe — remove push subscription */
export async function handlePushUnsubscribe(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }

  try {
    const body = await readJsonBody(req) as { endpoint?: string };
    if (!body?.endpoint) {
      sendJson(res, 400, { error: "Missing endpoint" });
      return;
    }

    await ctx.push.removeSubscription(body.endpoint);
    sendJson(res, 200, { success: true });
  } catch (err) {
    console.error("[push] unsubscribe error:", err);
    sendJson(res, 500, { error: "Internal server error" });
  }
}

/** GET /api/push/vapid-key — get VAPID public key for client */
export async function handlePushVapidKey(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: RestContext,
  auth: RestAuth | null
): Promise<void> {
  if (!auth) {
    sendJson(res, 401, { error: "Unauthorized" });
    return;
  }

  const publicKey = ctx.push.getPublicKey();
  if (!publicKey) {
    sendJson(res, 200, { publicKey: null, configured: false });
    return;
  }

  sendJson(res, 200, { publicKey, configured: true });
}

/** POST /api/push/test — send a test notification */
export async function handlePushTest(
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

  const success = await ctx.push.sendToUser(auth.user.id, {
    title: "Kovax: Тестовое уведомление",
    body: "Push-уведомления работают! 🎉",
    icon: "/pwa-192x192.png",
    tag: "test",
  });

  sendJson(res, 200, { success, configured: ctx.push.isConfigured() });
}