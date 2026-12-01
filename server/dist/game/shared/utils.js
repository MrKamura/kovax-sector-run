"use strict";
/**
 * Shared game utilities and formulas
 * Single source of truth for player stats, experience, and level calculations
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.energyCapForLevel = exports.playerStatsForLevel = exports.expToNextLevel = exports.clampLevel = void 0;
var utils_1 = require("../game/utils");
Object.defineProperty(exports, "clampLevel", { enumerable: true, get: function () { return utils_1.clampLevel; } });
Object.defineProperty(exports, "expToNextLevel", { enumerable: true, get: function () { return utils_1.expToNextLevel; } });
Object.defineProperty(exports, "playerStatsForLevel", { enumerable: true, get: function () { return utils_1.playerStatsForLevel; } });
Object.defineProperty(exports, "energyCapForLevel", { enumerable: true, get: function () { return utils_1.energyCapForLevel; } });
