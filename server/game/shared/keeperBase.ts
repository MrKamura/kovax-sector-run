/**
 * One locked base keeper for everyone. shipChoice is always keeper19;
 * visual identity comes from keeper evolution (appearance), not shell swaps.
 */

export const BASE_KEEPER_ID = "keeper19" as const;
/** @deprecated Legacy ids — only BASE_KEEPER_ID is assigned now. */
export const COSMETIC_KEEPER_IDS = ["keeper19", "keeper20"] as const;
export type CosmeticKeeperId = (typeof COSMETIC_KEEPER_IDS)[number];

export function isCosmeticKeeperId(value: unknown): value is CosmeticKeeperId {
  return value === "keeper19" || value === "keeper20";
}

/** Progress / combat key — always the base form. */
export function progressKeeperId(
  _shipChoice?: string | null
): typeof BASE_KEEPER_ID {
  return BASE_KEEPER_ID;
}

/**
 * Resolve which monsterProgress blob to read.
 * Prefers base; falls back to legacy keeper20 entry once if base missing.
 */
export function resolveProgressKeeperKey(
  progress: Record<string, unknown> | null | undefined
): string {
  if (progress && typeof progress === "object") {
    if (progress[BASE_KEEPER_ID]) return BASE_KEEPER_ID;
    if (progress.keeper20) return "keeper20";
  }
  return BASE_KEEPER_ID;
}
