/**
 * Client-side push notification helper.
 * Handles subscription, permission request, and notification display.
 */

export type PushPermissionState = "default" | "granted" | "denied";

/** Check if push notifications are supported */
export function isPushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Get current permission state */
export function getPermissionState(): PushPermissionState {
  if (!isPushSupported()) return "denied";
  return Notification.permission as PushPermissionState;
}

/** Request notification permission */
export async function requestPermission(): Promise<PushPermissionState> {
  if (!isPushSupported()) return "denied";
  const result = await Notification.requestPermission();
  return result as PushPermissionState;
}

/** Subscribe to push notifications */
export async function subscribeToPush(): Promise<boolean> {
  if (!isPushSupported()) return false;

  try {
    // Get VAPID public key from server
    const keyRes = await fetch("/api/push/vapid-key", { credentials: "include" });
    if (!keyRes.ok) return false;
    
    const { publicKey, configured } = await keyRes.json();
    if (!configured || !publicKey) {
      console.log("[Push] Server push not configured");
      return false;
    }

    // Get service worker registration
    const registration = await navigator.serviceWorker.ready;
    
    // Subscribe
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });

    // Send subscription to server
    const subJSON = subscription.toJSON();
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        subscription: {
          endpoint: subJSON.endpoint,
          keys: subJSON.keys,
        },
      }),
    });

    return res.ok;
  } catch (err) {
    console.error("[Push] Subscription failed:", err);
    return false;
  }
}

/** Unsubscribe from push notifications */
export async function unsubscribeFromPush(): Promise<boolean> {
  if (!isPushSupported()) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    
    if (subscription) {
      // Remove from server
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });

      // Unsubscribe
      await subscription.unsubscribe();
    }

    return true;
  } catch (err) {
    console.error("[Push] Unsubscription failed:", err);
    return false;
  }
}

/** Send a test notification */
export async function sendTestNotification(): Promise<boolean> {
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      credentials: "include",
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Convert VAPID key from base64 string to Uint8Array */
function urlBase64ToUint8Array(base64String: string): BufferSource {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer as ArrayBuffer;
}