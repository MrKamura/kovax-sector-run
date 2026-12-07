import { useRef, useSyncExternalStore } from "react";
import { createStore, type Store } from "./store";
import { createAuthSlice, type UserState, type AuthSlice } from "./slices/authSlice";
import { createPlayerSlice, type PlayerSlice, type PlayerState } from "./slices/playerSlice";
import { createUiSlice, type UiSlice } from "./slices/uiSlice";
import { createRetentionSlice, type RetentionSlice } from "./slices/retentionSlice";
import { createBaseSlice, type BaseSlice } from "./slices/baseSlice";

export type { PlayerState };
export type { UserState };
export type { DailyQuest, SectorQuestInfo, SectorMeta } from "./slices/uiSlice";
export type { AchievementItem, LoginStreakInfo, OfflineProgress } from "./slices/retentionSlice";
export type { BaseInfo, BaseModuleState } from "./slices/baseSlice";

type GameStore = AuthSlice &
  PlayerSlice &
  UiSlice &
  RetentionSlice &
  BaseSlice & {
    user: UserState | null;
    musicVolume: number; // 0..1
    sfxVolume: number; // 0..1
    loadSession: () => Promise<void>;
    register: (email: string, password: string) => Promise<void>;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    setNickname: (nickname: string) => Promise<void>;
    setMusicVolume: (value: number) => void;
    setSfxVolume: (value: number) => void;
  };

// ---------------------------------------------------------------------------
// Audio settings debounce helper (facade-only concern)
// ---------------------------------------------------------------------------

let saveSettingsTimer: number | null = null;
const scheduleSaveAudioSettings = (next: {
  musicVolume?: number;
  sfxVolume?: number;
}) => {
  if (typeof window === "undefined") {
    return;
  }
  if (saveSettingsTimer) {
    window.clearTimeout(saveSettingsTimer);
  }
  saveSettingsTimer = window.setTimeout(() => {
    saveSettingsTimer = null;
    void fetch("/api/user/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).catch(() => {
      // ignore network errors; we'll try again on next change
    });
  }, 350);
};

// ---------------------------------------------------------------------------
// Store singleton
// ---------------------------------------------------------------------------

export const gameStore: Store<GameStore> = (() => {
  const store = createStore<GameStore>({} as GameStore);
  const set: typeof store.setState = store.setState;

  // Player slice needs a lazy getState to read the full store (e.g. in triggerSkillSlot).
  const playerSlice = createPlayerSlice(
    set as (partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void)) => void,
    () => store.getState() as Record<string, unknown>
  );

  const retentionSlice = createRetentionSlice(
    set as (partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void)) => void,
    () => store.getState() as Record<string, unknown>
  );

  const baseSlice = createBaseSlice(
    set as (partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void)) => void,
    () => store.getState() as Record<string, unknown>
  );

  const initial: GameStore = {
    ...createAuthSlice(set),
    ...playerSlice,
    ...createUiSlice(set),
    ...retentionSlice,
    ...baseSlice,
    user: null,
    musicVolume: 0.45,
    sfxVolume: 0.55,
    setMusicVolume: (value) =>
      set((state) => {
        state.musicVolume = Math.max(0, Math.min(1, Number(value) || 0));
        scheduleSaveAudioSettings({ musicVolume: state.musicVolume });
      }),
    setSfxVolume: (value) =>
      set((state) => {
        state.sfxVolume = Math.max(0, Math.min(1, Number(value) || 0));
        scheduleSaveAudioSettings({ sfxVolume: state.sfxVolume });
      }),
  };

  store.setState(initial);
  return store;
})();

/**
 * React selector hook. Store often mutates nested fields in place (legacy set(s => …)),
 * so snapshots are keyed by store version (__v) for stable useSyncExternalStore.
 */
export function useGameStore<T>(selector: (state: GameStore) => T): T {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const cacheRef = useRef<{ v: number; value: T } | null>(null);

  const subscribe = (onStoreChange: () => void) =>
    gameStore.subscribe(() => onStoreChange());

  const getSnapshot = (): { v: number; value: T } => {
    const state = gameStore.getState() as GameStore & { __v?: number };
    const v = state.__v ?? 0;
    if (cacheRef.current && cacheRef.current.v === v) {
      return cacheRef.current;
    }
    const next = { v, value: selectorRef.current(gameStore.getState()) };
    cacheRef.current = next;
    return next;
  };

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).value;
}

export type { GameStore };