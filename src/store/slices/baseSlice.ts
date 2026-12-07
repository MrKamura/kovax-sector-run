// ---------------------------------------------------------------------------
// SetState type (same shape as other slices)
// ---------------------------------------------------------------------------

type SetState = (
  partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void),
  replace?: boolean
) => void;

type GetState = () => Record<string, unknown> & Partial<BaseSlice>;

// ---------------------------------------------------------------------------
// Slice types
// ---------------------------------------------------------------------------

export type BaseModuleState = {
  key: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  level: number;
  maxLevel: number;
  unlockLevel: number;
  unlocked: boolean;
  upgradeCost: number | null;
  upgradeResource: string | null;
  upgradeTimeMs: number | null;
  upgradeEndsAt: string | null;
  effect: Record<string, number>;
};

export type BaseInfo = {
  level: number;
  experience: number;
  modules: BaseModuleState[];
  unlockedModules: BaseModuleState[];
  totalEffects: Record<string, number>;
};

export type BaseSlice = {
  baseInfo: BaseInfo | null;
  baseLoading: boolean;
  baseError: string | null;

  loadBase: () => Promise<void>;
  upgradeBase: () => Promise<boolean>;
  upgradeModule: (moduleKey: string) => Promise<boolean>;
};

export function createBaseSlice(set: SetState, _get: GetState): BaseSlice {
  return {
    baseInfo: null,
    baseLoading: false,
    baseError: null,

    loadBase: async () => {
      set({ baseLoading: true, baseError: null });
      try {
        const res = await fetch("/api/base", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          set({ baseInfo: data });
        } else {
          const err = await res.json().catch(() => ({ error: "Failed to load base" }));
          set({ baseError: err.error });
        }
      } catch {
        set({ baseError: "Network error" });
      } finally {
        set({ baseLoading: false });
      }
    },

    upgradeBase: async () => {
      try {
        const res = await fetch("/api/base/upgrade", {
          method: "POST",
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          set({ baseInfo: data });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },

    upgradeModule: async (moduleKey: string) => {
      try {
        const res = await fetch("/api/base/module/upgrade", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ moduleKey }),
        });
        if (res.ok) {
          const data = await res.json();
          set({ baseInfo: data });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
  };
}