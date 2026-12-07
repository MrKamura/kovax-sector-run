import { DbService } from "./db.service";

export type PushSubscriptionData = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
};

export type PushPayload = {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  data?: Record<string, unknown>;
  tag?: string;
};

/**
 * Web Push notification service.
 * 
 * To use push notifications, you need:
 * 1. VAPID keys (generate with: npx web-push generate-vapid-keys)
 * 2. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in .env.local
 * 3. Install web-push: yarn add web-push
 * 
 * For now, this service stores subscriptions and provides the infrastructure.
 * Actual sending requires the web-push package and VAPID keys.
 */
export class PushService {
  private vapidPublicKey: string | null = null;
  private vapidPrivateKey: string | null = null;

  constructor(private readonly db: DbService) {
    this.vapidPublicKey = process.env.VAPID_PUBLIC_KEY || null;
    this.vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || null;
  }

  /** Check if push is configured (VAPID keys present) */
  isConfigured(): boolean {
    return !!(this.vapidPublicKey && this.vapidPrivateKey);
  }

  /** Get VAPID public key for client subscription */
  getPublicKey(): string | null {
    return this.vapidPublicKey;
  }

  /** Save a push subscription for a user */
  async saveSubscription(
    userId: number,
    subscription: PushSubscriptionData,
    userAgent?: string
  ): Promise<void> {
    await this.db.pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh_key, auth_key, user_agent)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = $1,
         p256dh_key = $3,
         auth_key = $4,
         user_agent = $5,
         updated_at = NOW()`,
      [userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, userAgent || null]
    );
  }

  /** Remove a push subscription */
  async removeSubscription(endpoint: string): Promise<void> {
    await this.db.pool.query(
      `DELETE FROM push_subscriptions WHERE endpoint = $1`,
      [endpoint]
    );
  }

  /** Remove all subscriptions for a user */
  async removeAllSubscriptions(userId: number): Promise<void> {
    await this.db.pool.query(
      `DELETE FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );
  }

  /** Get all subscriptions for a user */
  async getSubscriptions(userId: number): Promise<PushSubscriptionData[]> {
    const result = await this.db.pool.query(
      `SELECT endpoint, p256dh_key, auth_key FROM push_subscriptions WHERE user_id = $1`,
      [userId]
    );
    return result.rows.map((row: any) => ({
      endpoint: row.endpoint,
      keys: {
        p256dh: row.p256dh_key,
        auth: row.auth_key,
      },
    }));
  }

  /**
   * Send a push notification to a user.
   * 
   * NOTE: This requires the `web-push` package to be installed.
   * If not installed, this method logs a warning and returns false.
   * 
   * To install: yarn add web-push
   * To generate VAPID keys: npx web-push generate-vapid-keys
   */
  async sendToUser(userId: number, payload: PushPayload): Promise<boolean> {
    if (!this.isConfigured()) {
      console.log(`[Push] Not configured (missing VAPID keys). Skipping notification: ${payload.title}`);
      return false;
    }

    const subscriptions = await this.getSubscriptions(userId);
    if (subscriptions.length === 0) {
      return false;
    }

    // Try to use web-push if available
    try {
      // Dynamic import to avoid hard dependency
      const webPush = require("web-push");
      webPush.setVapidDetails(
        "mailto:admin@kovax-game.com",
        this.vapidPublicKey!,
        this.vapidPrivateKey!
      );

      const results = await Promise.allSettled(
        subscriptions.map((sub) =>
          webPush.sendNotification(sub, JSON.stringify(payload))
        )
      );

      // Clean up expired subscriptions
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result.status === "rejected") {
          const error = result.reason as any;
          if (error?.statusCode === 410 || error?.statusCode === 404) {
            // Subscription expired or not found — remove it
            await this.removeSubscription(subscriptions[i].endpoint);
          }
        }
      }

      const successCount = results.filter((r) => r.status === "fulfilled").length;
      console.log(`[Push] Sent to ${successCount}/${subscriptions.length} devices for user ${userId}`);
      return successCount > 0;
    } catch (err) {
      console.warn(`[Push] web-push package not available or error: ${(err as Error).message}`);
      return false;
    }
  }

  /** Send a push notification to all users */
  async sendToAll(payload: PushPayload): Promise<number> {
    if (!this.isConfigured()) {
      console.log(`[Push] Not configured. Skipping broadcast: ${payload.title}`);
      return 0;
    }

    const result = await this.db.pool.query(
      `SELECT DISTINCT user_id FROM push_subscriptions`
    );
    
    let sentCount = 0;
    for (const row of result.rows) {
      const success = await this.sendToUser(row.user_id, payload);
      if (success) sentCount++;
    }
    
    console.log(`[Push] Broadcast sent to ${sentCount}/${result.rows.length} users`);
    return sentCount;
  }
}