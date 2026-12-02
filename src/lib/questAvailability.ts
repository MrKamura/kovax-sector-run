import { useGameStore } from "@/store/gameStore";

/**
 * Check if a mob kill quest can be taken based on current game state
 */
export function useMobCanTake(sectorInfo: any, mobQuestInfo: any, activeMobQuest: any) {
  return !activeMobQuest &&
    (mobQuestInfo
      ? mobQuestInfo.available && !mobQuestInfo.completedAt
      : sectorInfo.available && !sectorInfo.completedAt);
}

/**
 * Check if a PvP kill quest can be taken based on current game state
 */
export function usePvpCanTake(sectorInfo: any, pvpQuestInfo: any, activePvpQuest: any) {
  return !activePvpQuest &&
    (pvpQuestInfo
      ? pvpQuestInfo.available && !pvpQuestInfo.completedAt
      : sectorInfo.available);
}

/**
 * Build a list of available quests for the current sector
 */
export function useBuildQuestList(
  activeQuests: any,
  currentSectorQuestInfo: any,
  currentSectorPvpAllowed: boolean,
  currentTime: number
) {
  const questsList: any[] = [];

  if (!currentSectorQuestInfo) {
    return questsList;
  }

  const sectorInfo = currentSectorQuestInfo;

  // Get active quests for current sector (expired by time are not considered active)
  const now = currentTime;
  const sectorActiveQuests = activeQuests
    .filter((q: any): q is NonNullable<typeof q> => q !== null)
    .filter((q: any) => q.sectorId === sectorInfo.sectorId)
    .filter((q: any) => q.completedAt === null && (q.expiresAt - now) > 0);

  // Check which quest types are already active (only non-expired)
  const activeMobQuest = sectorActiveQuests.find((q: any) => q.questType === "mob_kills");
  const activePvpQuest = sectorActiveQuests.find((q: any) => q.questType === "pvp_kills");

  // Get info for each quest type (if available)
  const mobQuestInfo = sectorInfo.questInfo?.mob_kills;
  const pvpQuestInfo = sectorInfo.questInfo?.pvp_kills;

  // available = can take now (not active and server says type is not closed today)
  const mobCanTake = useMobCanTake(sectorInfo, mobQuestInfo, activeMobQuest);

  questsList.push({
    sectorId: sectorInfo.sectorId,
    sectorName: sectorInfo.sectorName,
    questType: "mob_kills",
    available: mobCanTake,
    completedAt:
      activeMobQuest?.completedAt ||
      mobQuestInfo?.completedAt ||
      (!mobCanTake && !activeMobQuest ? sectorInfo.completedAt : null) ||
      null,
    timeUntilReset: mobQuestInfo?.completedAt
      ? mobQuestInfo.timeUntilReset ??
        (() => {
          const now = new Date();
          const tomorrowStart = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + 1
          );
          return Math.max(0, tomorrowStart.getTime() - currentTime);
        })()
      : mobQuestInfo?.timeUntilReset ?? sectorInfo.timeUntilReset,
    isActive: !!activeMobQuest,
  });

  // Add PvP quest only if PvP is allowed in current sector (not white sector)
  if (currentSectorPvpAllowed) {
    const pvpCanTake = usePvpCanTake(sectorInfo, pvpQuestInfo, activePvpQuest);

    questsList.push({
      sectorId: sectorInfo.sectorId,
      sectorName: sectorInfo.sectorName,
      questType: "pvp_kills",
      available: pvpCanTake,
      completedAt:
        activePvpQuest?.completedAt || pvpQuestInfo?.completedAt || null,
      timeUntilReset: pvpQuestInfo?.completedAt
        ? pvpQuestInfo.timeUntilReset ??
          (() => {
            const now = new Date();
            const tomorrowStart = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + 1
            );
            return Math.max(0, tomorrowStart.getTime() - currentTime);
          })()
        : pvpQuestInfo?.timeUntilReset ?? null,
      isActive: !!activePvpQuest,
    });
  }

  return questsList;
}

/**
 * Check if any quest can be taken in the current sector
 */
export function useCanTakeAnyQuest(quests: any[]) {
  return quests.some((q) => q.available && !q.isActive);
}

/**
 * Calculate time until quest reset
 */
export function calculateTimeUntilReset(completedAt: number | null, currentTime: number): number | null {
  if (!completedAt) return null;

  const now = new Date();
  const tomorrowStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );
  return Math.max(0, tomorrowStart.getTime() - currentTime);
}
