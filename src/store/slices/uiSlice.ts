import type { KeeperAppearance } from "../../../server/game/shared/keeperAppearance";

// ---------------------------------------------------------------------------
// SetState type (same shape as other slices)
// ---------------------------------------------------------------------------

type SetState = (
  partial: Record<string, unknown> | ((state: Record<string, unknown>) => Record<string, unknown> | void),
  replace?: boolean
) => void;

// ---------------------------------------------------------------------------
// Slice interface
// ---------------------------------------------------------------------------

export type DailyQuest = {
  id: number;
  sectorId: string;
  sectorName?: string;
  questType: "mob_kills" | "pvp_kills";
  killsRequired: number;
  killsCompleted: number;
  timeLimitMinutes: number;
  startedAt: number;
  expiresAt: number;
  completedAt: number | null;
  failedAt: number | null;
  rewardExp: number;
  rewardTokens: number;
  timeRemaining: number;
};

export type SectorQuestInfo = {
  sectorId: string;
  sectorName: string;
  available: boolean;
  completedAt: number | null;
  timeUntilReset: number | null;
  questInfo?: {
    mob_kills?: {
      available: boolean;
      completedAt: number | null;
      timeUntilReset: number | null;
    };
    pvp_kills?: {
      available: boolean;
      completedAt: number | null;
      timeUntilReset: number | null;
    };
  };
};

export type SectorMeta = {
  id: string;
  level: number;
  grade: number;
  name: string;
  title?: string;
  color: string;
};

export type UiSlice = {
  /** Developer mode (admin only) - enables evolution constructor and dev tools */
  devMode: boolean;
  setDevMode: (value: boolean) => void;
  /** Cycle of Vengeance buff from server (target sector, expiresAt) */
  vengeance: {
    targetUserId: number;
    targetNickname: string;
    expiresAt: number;
    targetSectorId: string | null;
    targetSectorName: string | null;
  } | null;
  setVengeance: (v: UiSlice["vengeance"]) => void;
  /** Hunted debuff from server (when someone is hunting you) */
  hunted: {
    hunterUserId: number;
    hunterNickname: string;
    expiresAt: number;
  } | null;
  setHunted: (v: UiSlice["hunted"]) => void;
  /** Daily quest progress for current sector */
  dailyQuest: DailyQuest | null;
  setDailyQuest: (quest: DailyQuest | null) => void;
  /** All active quests for current sector */
  activeQuests: Array<DailyQuest>;
  setActiveQuests: (quests: Array<DailyQuest>) => void;
  /** Quest availability for current sector */
  questAvailable: boolean;
  setQuestAvailable: (available: boolean) => void;
  /** Current sector quest info (when quest is null but we have sector info) */
  currentSectorQuestInfo: SectorQuestInfo | null;
  setCurrentSectorQuestInfo: (info: SectorQuestInfo | null) => void;
  /** Current sector id (set by Phaser on sector apply); used to ignore quest_progress for other sectors */
  currentSectorId: string | null;
  setCurrentSectorId: (id: string | null) => void;
  /** Current sector meta for HUD (sectors panel / lower-grade travel) */
  currentSectorMeta: SectorMeta | null;
  setCurrentSectorMeta: (meta: SectorMeta | null) => void;
  /** Local keeper visual evolution snapshot (from presence / skills) */
  keeperAppearance: KeeperAppearance | null;
  setKeeperAppearance: (appearance: KeeperAppearance | null) => void;
  /** Whether PvP is allowed in the current sector (false = white sector; hide PvP quest) */
  currentSectorPvpAllowed: boolean;
  setCurrentSectorPvpAllowed: (value: boolean) => void;
  /** Quest completion celebration (shows fanfare) */
  questCompleteReward: { exp: number; tokens: number } | null;
  setQuestCompleteReward: (reward: { exp: number; tokens: number } | null) => void;
  /** Safe exit: set true when user clicks Exit; arena sends request_exit and starts countdown */
  exitRequested: boolean;
  /** Seconds left until disconnect (5..0); null when not exiting */
  exitCountdown: number | null;
  requestExitGame: () => void;
  setExitCountdown: (seconds: number | null) => void;
  clearExitCountdown: () => void;
  /** Called by arena after sending request_exit: stop requesting, show 5s countdown */
  onExitRequestSent: () => void;
  /** If true, after exit_ready we also call logout (used by "Log out" button) */
  exitThenLogout: boolean;
  setExitThenLogout: (value: boolean) => void;
  /** Set by Phaser: true when local player health < ~25% (red vignette, tension music, etc.) */
  lowHealthActive: boolean;
  setLowHealthActive: (value: boolean) => void;
  /** Brief "X killed Y" message for sector (set by Phaser on sector_kill_flash), cleared after ~2s */
  sectorKillFlash: { killerName: string; victimName: string } | null;
  setSectorKillFlash: (v: { killerName: string; victimName: string } | null) => void;
};

// ---------------------------------------------------------------------------
// Slice factory
// ---------------------------------------------------------------------------

export function createUiSlice(set: SetState): UiSlice {
  return {
    devMode: false,
    setDevMode: (value) => set({ devMode: value }),
    vengeance: null,
    setVengeance: (v) => set({ vengeance: v }),
    hunted: null,
    setHunted: (v) => set({ hunted: v }),
    dailyQuest: null,
    setDailyQuest: (quest) => set({ dailyQuest: quest }),
    activeQuests: [],
    setActiveQuests: (quests) => set({ activeQuests: quests }),
    questAvailable: false,
    setQuestAvailable: (available: boolean) => set({ questAvailable: available }),
    currentSectorQuestInfo: null,
    setCurrentSectorQuestInfo: (info) => set({ currentSectorQuestInfo: info }),
    currentSectorId: null,
    setCurrentSectorId: (id) => set({ currentSectorId: id }),
    currentSectorMeta: null,
    setCurrentSectorMeta: (meta) => set({ currentSectorMeta: meta }),
    keeperAppearance: null,
    setKeeperAppearance: (appearance) => set({ keeperAppearance: appearance }),
    currentSectorPvpAllowed: false,
    setCurrentSectorPvpAllowed: (value) => set({ currentSectorPvpAllowed: value }),
    questCompleteReward: null,
    setQuestCompleteReward: (reward) => set({ questCompleteReward: reward }),
    exitRequested: false,
    exitCountdown: null,
    requestExitGame: () => set({ exitRequested: true }),
    setExitCountdown: (seconds) => set({ exitCountdown: seconds }),
    clearExitCountdown: () =>
      set({ exitRequested: false, exitCountdown: null }),
    onExitRequestSent: () =>
      set({ exitRequested: false, exitCountdown: 5 }),
    exitThenLogout: false,
    setExitThenLogout: (value) => set({ exitThenLogout: value }),
    lowHealthActive: false,
    setLowHealthActive: (value) => set({ lowHealthActive: value }),
    sectorKillFlash: null,
    setSectorKillFlash: (v) => set({ sectorKillFlash: v }),
  };
}