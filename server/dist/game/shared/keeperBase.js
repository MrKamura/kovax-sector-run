"use strict";
/**
 * One locked base keeper for everyone. shipChoice is always keeper19;
 * visual identity comes from keeper evolution (appearance), not shell swaps.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.COSMETIC_KEEPER_IDS = exports.BASE_KEEPER_ID = void 0;
exports.isCosmeticKeeperId = isCosmeticKeeperId;
exports.progressKeeperId = progressKeeperId;
exports.resolveProgressKeeperKey = resolveProgressKeeperKey;
exports.BASE_KEEPER_ID = "keeper19";
/** @deprecated Legacy ids — only BASE_KEEPER_ID is assigned now. */
exports.COSMETIC_KEEPER_IDS = ["keeper19", "keeper20"];
function isCosmeticKeeperId(value) {
    return value === "keeper19" || value === "keeper20";
}
/** Progress / combat key — always the base form. */
function progressKeeperId(_shipChoice) {
    return exports.BASE_KEEPER_ID;
}
/**
 * Resolve which monsterProgress blob to read.
 * Prefers base; falls back to legacy keeper20 entry once if base missing.
 */
function resolveProgressKeeperKey(progress) {
    if (progress && typeof progress === "object") {
        if (progress[exports.BASE_KEEPER_ID])
            return exports.BASE_KEEPER_ID;
        if (progress.keeper20)
            return "keeper20";
    }
    return exports.BASE_KEEPER_ID;
}
