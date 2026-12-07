/**
 * Base system definitions — shared between client and server.
 */

export type BaseModuleCategory = "production" | "research" | "defense" | "social" | "utility";

export type BaseModuleEffectType =
  | "keeper_slots"
  | "mutation_speed"
  | "craft_recipes"
  | "defense_power"
  | "shield_power"
  | "detection_range"
  | "resource_cap"
  | "clan_features";

export type BaseModuleDef = {
  key: string;
  name: string;
  description: string;
  icon: string;
  category: BaseModuleCategory;
  unlockLevel: number;
  maxLevel: number;
  baseUpgradeCost: number;
  baseUpgradeResource: "scrap" | "tokens";
  effectType: BaseModuleEffectType;
  effectPerLevel: Record<string, number>;
  sortOrder: number;
};

export const BASE_MODULES: BaseModuleDef[] = [
  {
    key: "hangar",
    name: "Ангар",
    description: "Хранение киперов. Увеличивает количество сохраняемых форм.",
    icon: "🏗️",
    category: "production",
    unlockLevel: 5,
    maxLevel: 10,
    baseUpgradeCost: 150,
    baseUpgradeResource: "scrap",
    effectType: "keeper_slots",
    effectPerLevel: { slots_per_level: 1 },
    sortOrder: 10,
  },
  {
    key: "laboratory",
    name: "Лаборатория",
    description: "Ускоряет прокачку мутаций.",
    icon: "🔬",
    category: "research",
    unlockLevel: 10,
    maxLevel: 10,
    baseUpgradeCost: 300,
    baseUpgradeResource: "scrap",
    effectType: "mutation_speed",
    effectPerLevel: { speed_bonus_per_level: 0.1 },
    sortOrder: 20,
  },
  {
    key: "workshop",
    name: "Мастерская",
    description: "Открывает новые рецепты крафта.",
    icon: "🔧",
    category: "production",
    unlockLevel: 15,
    maxLevel: 10,
    baseUpgradeCost: 500,
    baseUpgradeResource: "scrap",
    effectType: "craft_recipes",
    effectPerLevel: { recipes_per_level: 1 },
    sortOrder: 30,
  },
  {
    key: "turret",
    name: "Турель",
    description: "Автоматическая защита базы от врагов.",
    icon: "🗼",
    category: "defense",
    unlockLevel: 20,
    maxLevel: 10,
    baseUpgradeCost: 800,
    baseUpgradeResource: "scrap",
    effectType: "defense_power",
    effectPerLevel: { power_per_level: 50 },
    sortOrder: 40,
  },
  {
    key: "shield_generator",
    name: "Генератор щита",
    description: "Создаёт защитный барьер вокруг базы.",
    icon: "🛡️",
    category: "defense",
    unlockLevel: 25,
    maxLevel: 10,
    baseUpgradeCost: 1200,
    baseUpgradeResource: "tokens",
    effectType: "shield_power",
    effectPerLevel: { power_per_level: 100 },
    sortOrder: 50,
  },
  {
    key: "radar",
    name: "Радар",
    description: "Обнаруживает боссов и чёрные дыры в соседних секторах.",
    icon: "📡",
    category: "utility",
    unlockLevel: 30,
    maxLevel: 10,
    baseUpgradeCost: 2000,
    baseUpgradeResource: "tokens",
    effectType: "detection_range",
    effectPerLevel: { range_per_level: 1 },
    sortOrder: 60,
  },
  {
    key: "storage",
    name: "Хранилище",
    description: "Увеличивает лимит ресурсов.",
    icon: "📦",
    category: "utility",
    unlockLevel: 35,
    maxLevel: 10,
    baseUpgradeCost: 3000,
    baseUpgradeResource: "scrap",
    effectType: "resource_cap",
    effectPerLevel: { cap_per_level: 1000 },
    sortOrder: 70,
  },
  {
    key: "club",
    name: "Клуб",
    description: "Открывает клан-хранилище и клан-ивенты.",
    icon: "🏛️",
    category: "social",
    unlockLevel: 40,
    maxLevel: 5,
    baseUpgradeCost: 5000,
    baseUpgradeResource: "tokens",
    effectType: "clan_features",
    effectPerLevel: { features_per_level: 1 },
    sortOrder: 80,
  },
];

export const BASE_MODULE_CATEGORIES: Record<BaseModuleCategory, string> = {
  production: "🏭 Производство",
  research: "🔬 Исследования",
  defense: "🛡️ Оборона",
  social: "🏛️ Социальное",
  utility: "🔧 Утилиты",
};

/** Calculate upgrade cost for a module at a given level */
export function getModuleUpgradeCost(module: BaseModuleDef, currentLevel: number): number {
  // Exponential cost: base * (1.5 ^ level)
  return Math.round(module.baseUpgradeCost * Math.pow(1.5, currentLevel));
}

/** Calculate upgrade time in ms for a module at a given level */
export function getModuleUpgradeTime(module: BaseModuleDef, currentLevel: number): number {
  // Base time: 5 minutes * (1.2 ^ level)
  return Math.round(5 * 60 * 1000 * Math.pow(1.2, currentLevel));
}

/** Get effect value for a module at a given level */
export function getModuleEffect(module: BaseModuleDef, level: number): Record<string, number> {
  const effect: Record<string, number> = {};
  for (const [key, value] of Object.entries(module.effectPerLevel)) {
    effect[key] = value * level;
  }
  return effect;
}

/** Check if a module is unlocked for a player at given base level */
export function isModuleUnlocked(module: BaseModuleDef, baseLevel: number): boolean {
  return baseLevel >= module.unlockLevel;
}

/** Get all unlocked modules for a base level */
export function getUnlockedModules(baseLevel: number): BaseModuleDef[] {
  return BASE_MODULES.filter((m) => isModuleUnlocked(m, baseLevel)).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}