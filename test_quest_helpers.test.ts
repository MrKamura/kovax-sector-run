/**
 * Simple test to verify quest availability helpers work correctly
 * This is a mechanical verification, not a full integration test
 */

import {
  useMobCanTake,
  usePvpCanTake,
  useBuildQuestList,
  useCanTakeAnyQuest,
  calculateTimeUntilReset,
} from "@/lib/questAvailability";

// Mock sector info
const mockSectorInfo = {
  sectorId: "L1-01",
  sectorName: "Sector 1-1",
  available: true,
  completedAt: null,
  timeUntilReset: null,
  questInfo: {
    mob_kills: {
      available: true,
      completedAt: null,
      timeUntilReset: null,
    },
    pvp_kills: {
      available: true,
      completedAt: null,
      timeUntilReset: null,
    },
  },
};

// Test 1: useMobCanTake
console.log("Test 1: useMobCanTake");
const mobCanTake1 = useMobCanTake(mockSectorInfo, mockSectorInfo.questInfo.mob_kills, null);
console.log("  Can take mob quest (no active):", mobCanTake1); // Should be true

const mobCanTake2 = useMobCanTake(mockSectorInfo, mockSectorInfo.questInfo.mob_kills, { completedAt: null });
console.log("  Can take mob quest (active):", mobCanTake2); // Should be false

// Test 2: usePvpCanTake
console.log("\nTest 2: usePvpCanTake");
const pvpCanTake1 = usePvpCanTake(mockSectorInfo, mockSectorInfo.questInfo.pvp_kills, null);
console.log("  Can take PvP quest (no active):", pvpCanTake1); // Should be true

const pvpCanTake2 = usePvpCanTake(mockSectorInfo, mockSectorInfo.questInfo.pvp_kills, { completedAt: null });
console.log("  Can take PvP quest (active):", pvpCanTake2); // Should be false

// Test 3: useCanTakeAnyQuest
console.log("\nTest 3: useCanTakeAnyQuest");
const mockQuests = [
  { sectorId: "L1-01", sectorName: "Sector 1-1", questType: "mob_kills", available: true, completedAt: null, timeUntilReset: null, isActive: false },
  { sectorId: "L1-01", sectorName: "Sector 1-1", questType: "pvp_kills", available: false, completedAt: null, timeUntilReset: null, isActive: true },
];
const canTakeAny = useCanTakeAnyQuest(mockQuests);
console.log("  Can take any quest:", canTakeAny); // Should be true (mob quest available)

// Test 4: calculateTimeUntilReset
console.log("\nTest 4: calculateTimeUntilReset");
const now = Date.now();
const tomorrow = new Date(now);
tomorrow.setDate(tomorrow.getDate() + 1);
const timeUntilReset = calculateTimeUntilReset(tomorrow.getTime(), now);
console.log("  Time until reset (tomorrow):", timeUntilReset > 0 ? "Valid" : "Invalid");
console.log("  Time until reset value:", timeUntilReset);

const nullReset = calculateTimeUntilReset(null, now);
console.log("  Time until reset (null):", nullReset); // Should be null

console.log("\nAll tests completed!");
