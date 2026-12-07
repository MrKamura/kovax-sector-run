export type AchievementCategory =
  | "pve"
  | "pvp"
  | "exploration"
  | "social"
  | "survival"
  | "special";

export type AchievementConditionType =
  | "mob_kills_total"
  | "pvp_kills_total"
  | "monster_streak_best"
  | "pvp_streak_best"
  | "sectors_visited"
  | "chat_messages_sent"
  | "damage_dealt_total"
  | "quests_completed_total"
  | "revenge_kills_total"
  | "survival_time_no_damage"
  | "max_level_reached"
  | "scrap_collected_total"
  | "tokens_earned_total"
  | "sector_grade_reached"
  | "tournament_top10";

export type AchievementDef = {
  key: string;
  name: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  conditionType: AchievementConditionType;
  conditionTarget: number;
  rewardTokens: number;
  rewardCosmetic: string | null;
  rewardTitle: string | null;
  sortOrder: number;
};

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  // ── PvE (8) ──────────────────────────────────────────────────────
  {
    key: "kill_100_mobs",
    name: "Первая кровь",
    description: "Убить 100 мобов",
    category: "pve",
    icon: "⚔️",
    conditionType: "mob_kills_total",
    conditionTarget: 100,
    rewardTokens: 50,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 1,
  },
  {
    key: "kill_500_mobs",
    name: "Охотник",
    description: "Убить 500 мобов",
    category: "pve",
    icon: "🏹",
    conditionType: "mob_kills_total",
    conditionTarget: 500,
    rewardTokens: 200,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 2,
  },
  {
    key: "kill_1000_mobs",
    name: "Истребитель",
    description: "Убить 1000 мобов",
    category: "pve",
    icon: "💀",
    conditionType: "mob_kills_total",
    conditionTarget: 1000,
    rewardTokens: 500,
    rewardCosmetic: "beam",
    rewardTitle: null,
    sortOrder: 3,
  },
  {
    key: "kill_5000_mobs",
    name: "Уничтожитель",
    description: "Убить 5000 мобов",
    category: "pve",
    icon: "☠️",
    conditionType: "mob_kills_total",
    conditionTarget: 5000,
    rewardTokens: 2000,
    rewardCosmetic: "shield",
    rewardTitle: null,
    sortOrder: 4,
  },
  {
    key: "streak_10",
    name: "Серия",
    description: "10 убийств подряд",
    category: "pve",
    icon: "🔥",
    conditionType: "monster_streak_best",
    conditionTarget: 10,
    rewardTokens: 100,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 5,
  },
  {
    key: "streak_25",
    name: "Неудержимый",
    description: "25 убийств подряд",
    category: "pve",
    icon: "💥",
    conditionType: "monster_streak_best",
    conditionTarget: 25,
    rewardTokens: 300,
    rewardCosmetic: "fury",
    rewardTitle: null,
    sortOrder: 6,
  },
  {
    key: "streak_50",
    name: "Легенда арены",
    description: "50 убийств подряд",
    category: "pve",
    icon: "👑",
    conditionType: "monster_streak_best",
    conditionTarget: 50,
    rewardTokens: 1000,
    rewardCosmetic: "fury",
    rewardTitle: null,
    sortOrder: 7,
  },
  {
    key: "quests_50",
    name: "Квестолог",
    description: "Выполнить 50 квестов",
    category: "pve",
    icon: "📋",
    conditionType: "quests_completed_total",
    conditionTarget: 50,
    rewardTokens: 250,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 8,
  },

  // ── PvP (6) ──────────────────────────────────────────────────────
  {
    key: "pvp_10",
    name: "Первая кровь",
    description: "Убить 10 игроков",
    category: "pvp",
    icon: "🩸",
    conditionType: "pvp_kills_total",
    conditionTarget: 10,
    rewardTokens: 100,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 10,
  },
  {
    key: "pvp_50",
    name: "Ветеран",
    description: "Убить 50 игроков",
    category: "pvp",
    icon: "🎖️",
    conditionType: "pvp_kills_total",
    conditionTarget: 50,
    rewardTokens: 500,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 11,
  },
  {
    key: "pvp_200",
    name: "Палач",
    description: "Убить 200 игроков",
    category: "pvp",
    icon: "⚡",
    conditionType: "pvp_kills_total",
    conditionTarget: 200,
    rewardTokens: 2000,
    rewardCosmetic: "warp",
    rewardTitle: null,
    sortOrder: 12,
  },
  {
    key: "revenge_10",
    name: "Мститель",
    description: "10 убийств из мести",
    category: "pvp",
    icon: "😤",
    conditionType: "revenge_kills_total",
    conditionTarget: 10,
    rewardTokens: 200,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 13,
  },
  {
    key: "revenge_50",
    name: "Каратель",
    description: "50 убийств из мести",
    category: "pvp",
    icon: "🔱",
    conditionType: "revenge_kills_total",
    conditionTarget: 50,
    rewardTokens: 1000,
    rewardCosmetic: "gravity",
    rewardTitle: null,
    sortOrder: 14,
  },
  {
    key: "pvp_streak_5",
    name: "Ярость битвы",
    description: "5 PvP убийств подряд",
    category: "pvp",
    icon: "🗡️",
    conditionType: "pvp_kills_total",
    conditionTarget: 5,
    rewardTokens: 300,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 15,
  },

  // ── Exploration (5) ──────────────────────────────────────────────
  {
    key: "sectors_5",
    name: "Исследователь",
    description: "Побывать в 5 секторах",
    category: "exploration",
    icon: "🧭",
    conditionType: "sectors_visited",
    conditionTarget: 5,
    rewardTokens: 100,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 20,
  },
  {
    key: "sectors_15",
    name: "Странник",
    description: "Побывать в 15 секторах",
    category: "exploration",
    icon: "🌍",
    conditionType: "sectors_visited",
    conditionTarget: 15,
    rewardTokens: 300,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 21,
  },
  {
    key: "sectors_25",
    name: "Картограф",
    description: "Побывать во всех 25 секторах",
    category: "exploration",
    icon: "🗺️",
    conditionType: "sectors_visited",
    conditionTarget: 25,
    rewardTokens: 1000,
    rewardCosmetic: "haste",
    rewardTitle: null,
    sortOrder: 22,
  },
  {
    key: "grade_3",
    name: "Смелый",
    description: "Достичь сектора grade 3",
    category: "exploration",
    icon: "🏔️",
    conditionType: "max_level_reached",
    conditionTarget: 3,
    rewardTokens: 200,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 23,
  },
  {
    key: "grade_5",
    name: "Легенда секторов",
    description: "Достичь сектора grade 5",
    category: "exploration",
    icon: "⭐",
    conditionType: "max_level_reached",
    conditionTarget: 5,
    rewardTokens: 2000,
    rewardCosmetic: "heal",
    rewardTitle: null,
    sortOrder: 24,
  },

  // ── Social (4) ───────────────────────────────────────────────────
  {
    key: "chat_50",
    name: "Болтун",
    description: "Отправить 50 сообщений",
    category: "social",
    icon: "💬",
    conditionType: "chat_messages_sent",
    conditionTarget: 50,
    rewardTokens: 100,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 30,
  },
  {
    key: "chat_200",
    name: "Собеседник",
    description: "Отправить 200 сообщений",
    category: "social",
    icon: "🗨️",
    conditionType: "chat_messages_sent",
    conditionTarget: 200,
    rewardTokens: 300,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 31,
  },
  {
    key: "chat_500",
    name: "Радиоголос",
    description: "Отправить 500 сообщений",
    category: "social",
    icon: "📡",
    conditionType: "chat_messages_sent",
    conditionTarget: 500,
    rewardTokens: 750,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 32,
  },
  {
    key: "tournament_top10",
    name: "Чемпион",
    description: "Войти в топ-10 турнира",
    category: "social",
    icon: "🏆",
    conditionType: "pvp_kills_total",
    conditionTarget: 1,
    rewardTokens: 500,
    rewardCosmetic: null,
    rewardTitle: "tournament_champion",
    sortOrder: 33,
  },

  // ── Survival (5) ─────────────────────────────────────────────────
  {
    key: "survive_5min",
    name: "Выживший",
    description: "Выжить 5 минут без урона",
    category: "survival",
    icon: "🛡️",
    conditionType: "survival_time_no_damage",
    conditionTarget: 300,
    rewardTokens: 100,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 40,
  },
  {
    key: "survive_15min",
    name: "Неуязвимый",
    description: "Выжить 15 минут без урона",
    category: "survival",
    icon: "💎",
    conditionType: "survival_time_no_damage",
    conditionTarget: 900,
    rewardTokens: 300,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 41,
  },
  {
    key: "survive_30min",
    name: "Бессмертный",
    description: "Выжить 30 минут без урона",
    category: "survival",
    icon: "✨",
    conditionType: "survival_time_no_damage",
    conditionTarget: 1800,
    rewardTokens: 750,
    rewardCosmetic: "shield",
    rewardTitle: null,
    sortOrder: 42,
  },
  {
    key: "level_50",
    name: "Половина пути",
    description: "Достичь 50 уровня",
    category: "survival",
    icon: "📈",
    conditionType: "max_level_reached",
    conditionTarget: 50,
    rewardTokens: 500,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 43,
  },
  {
    key: "level_100",
    name: "Абсолют",
    description: "Достичь 100 уровня",
    category: "survival",
    icon: "🌟",
    conditionType: "max_level_reached",
    conditionTarget: 100,
    rewardTokens: 5000,
    rewardCosmetic: "beam",
    rewardTitle: null,
    sortOrder: 44,
  },

  // ── Special (3) ──────────────────────────────────────────────────
  {
    key: "scrap_1000",
    name: "Металлурт",
    description: "Собрать 1000 скрапа",
    category: "special",
    icon: "⚙️",
    conditionType: "mob_kills_total",
    conditionTarget: 1000,
    rewardTokens: 150,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 50,
  },
  {
    key: "scrap_10000",
    name: "Магнат",
    description: "Собрать 10000 скрапа",
    category: "special",
    icon: "💰",
    conditionType: "mob_kills_total",
    conditionTarget: 10000,
    rewardTokens: 1000,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 51,
  },
  {
    key: "tokens_5000",
    name: "Богач",
    description: "Накопить 5000 токенов",
    category: "special",
    icon: "💎",
    conditionType: "pvp_kills_total",
    conditionTarget: 1,
    rewardTokens: 500,
    rewardCosmetic: null,
    rewardTitle: null,
    sortOrder: 52,
  },
];

export function getAchievementByKey(key: string): AchievementDef | undefined {
  return ACHIEVEMENT_DEFS.find((a) => a.key === key);
}

export function getAchievementsByCategory(
  category: AchievementCategory
): AchievementDef[] {
  return ACHIEVEMENT_DEFS.filter((a) => a.category === category);
}