// Types
export type AchievementItem = {
  achievementId: number;
  achievementKey: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  conditionType: string;
  conditionTarget: number;
  currentValue: number;
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
  rewardClaimed: boolean;
  rewardTokens: number;
  rewardCosmetic: string | null;
  rewardTitle: string | null;
};

export type LoginStreakInfo = {
  currentStreak: number;
  bestStreak: number;
  lastLoginDate: string | null;
  freezeCount: number;
  totalDays: number;
  todayReward: {
    day: number;
    tokens: number;
    scrap: number;
    chest: boolean;
  } | null;
  canClaimToday: boolean;
};

export type OfflineProgress = {
  hoursOffline: number;
  scrapEarned: number;
  tokensEarned: number;
  isStale: boolean;
  message: string;
};

// ---------------------------------------------------------------------------
// SetState type (same shape as other slices)
// ---------------------------------------------------------------------------

type SetState = (
  partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void),
  replace?: boolean
) => void;

type GetState = () => Record<string, unknown> & Partial<RetentionSlice>;

// ---------------------------------------------------------------------------
// Slice interface
// ---------------------------------------------------------------------------

export type RetentionSlice = {
  // State
  achievements: AchievementItem[];
  achievementsLoading: boolean;
  loginStreak: LoginStreakInfo | null;
  loginStreakLoading: boolean;
  offlineProgress: OfflineProgress | null;
  offlineProgressLoading: boolean;
  pendingLoginReward: { tokens: number; scrap: number; chest: boolean; streak: number } | null;
  pendingOfflineReward: OfflineProgress | null;

  // Push notification state
  pushPermission: "default" | "granted" | "denied" | "unsupported";
  pushSubscribed: boolean;
  pushLoading: boolean;

  // Actions
  loadAchievements: () => Promise<void>;
  claimAchievementReward: (key: string) => Promise<boolean>;
  loadLoginStreak: () => Promise<void>;
  claimLoginReward: () => Promise<void>;
  freezeLoginStreak: () => Promise<boolean>;
  loadOfflineProgress: () => Promise<void>;
  claimOfflineProgress: () => Promise<void>;
  clearPendingLoginReward: () => void;
  clearPendingOfflineReward: () => void;

  // Push notification actions
  requestPushPermission: () => Promise<void>;
  subscribePush: () => Promise<boolean>;
  unsubscribePush: () => Promise<void>;
  loadPushState: () => Promise<void>;
};

// ---------------------------------------------------------------------------
// Slice factory
// ---------------------------------------------------------------------------

export function createRetentionSlice(set: SetState, get: GetState): RetentionSlice {
  return {
    achievements: [],
    achievementsLoading: false,
    loginStreak: null,
    loginStreakLoading: false,
    offlineProgress: null,
    offlineProgressLoading: false,
    pendingLoginReward: null,
    pendingOfflineReward: null,

    // Push notification state defaults
    pushPermission: "default",
    pushSubscribed: false,
    pushLoading: false,

    loadAchievements: async () => {
      set({ achievementsLoading: true });
      try {
        const res = await fetch("/api/achievements", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          set({ achievements: data });
        }
      } catch {
        // ignore
      } finally {
        set({ achievementsLoading: false });
      }
    },

    claimAchievementReward: async (key: string) => {
      try {
        const res = await fetch("/api/achievements/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ key }),
        });
        if (res.ok) {
          // Refresh achievements
          await (get() as RetentionSlice).loadAchievements();
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },

    loadLoginStreak: async () => {
      set({ loginStreakLoading: true });
      try {
        const res = await fetch("/api/login-streak", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          set({ loginStreak: data });
        }
      } catch {
        // ignore
      } finally {
        set({ loginStreakLoading: false });
      }
    },

    claimLoginReward: async () => {
      try {
        const res = await fetch("/api/login-streak/claim", {
          method: "POST",
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.reward) {
            set({
              pendingLoginReward: {
                tokens: data.reward.tokens,
                scrap: data.reward.scrap,
                chest: data.reward.chest,
                streak: data.streak,
              },
            });
          }
          // Refresh streak info
          await (get() as RetentionSlice).loadLoginStreak();
        }
      } catch {
        // ignore
      }
    },

    freezeLoginStreak: async () => {
      try {
        const res = await fetch("/api/login-streak/freeze", {
          method: "POST",
          credentials: "include",
        });
        if (res.ok) {
          await (get() as RetentionSlice).loadLoginStreak();
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },

    loadOfflineProgress: async () => {
      set({ offlineProgressLoading: true });
      try {
        const res = await fetch("/api/offline-progress", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (data) {
            set({ offlineProgress: data });
          }
        }
      } catch {
        // ignore
      } finally {
        set({ offlineProgressLoading: false });
      }
    },

    claimOfflineProgress: async () => {
      try {
        const res = await fetch("/api/offline-progress/claim", {
          method: "POST",
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          if (data) {
            set({ pendingOfflineReward: data });
          }
        }
      } catch {
        // ignore
      }
    },

    clearPendingLoginReward: () => set({ pendingLoginReward: null }),
    clearPendingOfflineReward: () => set({ pendingOfflineReward: null }),

    requestPushPermission: async () => {
      set({ pushLoading: true });
      try {
        const { requestPermission, isPushSupported } = await import("@/lib/pushNotifications");
        if (!isPushSupported()) {
          set({ pushPermission: "unsupported" });
          return;
        }
        const permission = await requestPermission();
        set({ pushPermission: permission });
      } catch {
        // ignore
      } finally {
        set({ pushLoading: false });
      }
    },

    subscribePush: async () => {
      set({ pushLoading: true });
      try {
        const { subscribeToPush } = await import("@/lib/pushNotifications");
        const success = await subscribeToPush();
        set({ pushSubscribed: success });
        return success;
      } catch {
        return false;
      } finally {
        set({ pushLoading: false });
      }
    },

    unsubscribePush: async () => {
      set({ pushLoading: true });
      try {
        const { unsubscribeFromPush } = await import("@/lib/pushNotifications");
        await unsubscribeFromPush();
        set({ pushSubscribed: false });
      } catch {
        // ignore
      } finally {
        set({ pushLoading: false });
      }
    },

    loadPushState: async () => {
      try {
        const { isPushSupported, getPermissionState } = await import("@/lib/pushNotifications");
        if (!isPushSupported()) {
          set({ pushPermission: "unsupported" });
          return;
        }
        const permission = getPermissionState();
        set({ pushPermission: permission });

        // Check if already subscribed
        if (permission === "granted") {
          const registration = await navigator.serviceWorker?.ready;
          if (registration) {
            const subscription = await registration.pushManager.getSubscription();
            set({ pushSubscribed: !!subscription });
          }
        }
      } catch {
        // ignore
      }
    },
  };
}