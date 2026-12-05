/**
 * Shared enemy texture keys + space-themed HUD names.
 * Visuals are procedural (Arena3D `createEnemyMesh`) — floaters / suits / craft.
 * Texture keys stay stable for WS / sector config compat.
 */

export const ENEMY_TEXTURE_KEYS = [
  // Legacy keys (kept for save/WS compat)
  "enemy_blue_1",
  "enemy_red_2",
  "enemy_green_3",
  "enemy_black_4",
  "enemy_alt_blue",
  "enemy_alt_red",
  "enemy_alt_green",
  "enemy_alt_black",
  // Expanded roster keys (space species / craft)
  "enemy_mushnub",
  "enemy_pink_slime",
  "enemy_chicken",
  "enemy_frog",
  "enemy_glub",
  "enemy_fish",
  "enemy_birb",
  "enemy_cactoro",
  "enemy_armabee",
  "enemy_goleling",
  "enemy_alpaking",
  "enemy_goblin",
  "enemy_wizard",
  "enemy_orc",
  "enemy_squidle",
  "enemy_yeti",
  "enemy_ghost_skull",
  "enemy_mushnub_evo",
  "enemy_glub_evo",
  "enemy_armabee_evo",
  "enemy_goleling_evo",
  "enemy_alpaking_evo",
  "enemy_mushroom_king",
  "enemy_giant",
] as const;

export type EnemyTextureKey = (typeof ENEMY_TEXTURE_KEYS)[number];

/** Texture keys that can appear on the wire (keepers + enemies). */
export const WORLD_ENEMY_TEXTURE_KEYS = [
  "mob_keeper19",
  "mob_keeper20",
  ...ENEMY_TEXTURE_KEYS,
] as const;

export type WorldEnemyTextureKey = (typeof WORLD_ENEMY_TEXTURE_KEYS)[number];

/** Display names (RU) — space floaters, suits, craft. */
export const ENEMY_DISPLAY_NAMES: Record<EnemyTextureKey, string> = {
  enemy_blue_1: "Криолит",
  enemy_red_2: "Плазмоид",
  enemy_green_3: "Токсиспора",
  enemy_black_4: "Дрон-Тень",
  enemy_alt_blue: "Кристалл-Разведчик",
  enemy_alt_red: "Ударный Шард",
  enemy_alt_green: "Желе-Сгусток",
  enemy_alt_black: "Зонд-Вихрь",
  enemy_mushnub: "Спороид",
  enemy_pink_slime: "Небула-Слизь",
  enemy_chicken: "Скат-Крыло",
  enemy_frog: "Мантокрыл",
  enemy_glub: "Пузырь-Войд",
  enemy_fish: "Иглоскат",
  enemy_birb: "Парусник",
  enemy_cactoro: "Дисколёт",
  enemy_armabee: "Шершень-Истребитель",
  enemy_goleling: "Скафандр-Страж",
  enemy_alpaking: "Кольцевой Зонд",
  enemy_goblin: "Пилот-Капсула",
  enemy_wizard: "ЭВА-Монах",
  enemy_orc: "Тяжёлый Скафандр",
  enemy_squidle: "Глубокоскат",
  enemy_yeti: "Крио-Скафандр",
  enemy_ghost_skull: "Призрак-Дрон",
  enemy_mushnub_evo: "Споророй",
  enemy_glub_evo: "Войд-Кластер",
  enemy_armabee_evo: "Оса-Фрегат",
  enemy_goleling_evo: "Штурмовой Скафандр",
  enemy_alpaking_evo: "Орбитальный Страж",
  enemy_mushroom_king: "Трон-Тарелка",
  enemy_giant: "Дредноут-Осколок",
};

/**
 * @deprecated Fantasy Quaternius GLBs are no longer used for live enemies.
 * Kept as empty map so older imports compile; visuals = procedural.
 */
export const ENEMY_GLB_BY_TEXTURE: Record<EnemyTextureKey, string> = Object.fromEntries(
  ENEMY_TEXTURE_KEYS.map((k) => [k, `procedural:enemy:${k}`])
) as Record<EnemyTextureKey, string>;

/** Sector grade → spawn pool (harder grades unlock fiercer roles). */
export const ENEMY_TEXTURES_BY_GRADE: Record<number, readonly EnemyTextureKey[]> = {
  1: [
    "enemy_mushnub",
    "enemy_pink_slime",
    "enemy_chicken",
    "enemy_frog",
    "enemy_glub",
    "enemy_fish",
    "enemy_birb",
    "enemy_cactoro",
    "enemy_blue_1",
    "enemy_green_3",
  ],
  2: [
    "enemy_blue_1",
    "enemy_green_3",
    "enemy_black_4",
    "enemy_armabee",
    "enemy_goleling",
    "enemy_alpaking",
    "enemy_goblin",
    "enemy_wizard",
    "enemy_cactoro",
    "enemy_glub",
    "enemy_alt_green",
    "enemy_alt_black",
  ],
  3: [
    "enemy_red_2",
    "enemy_alt_blue",
    "enemy_orc",
    "enemy_squidle",
    "enemy_yeti",
    "enemy_ghost_skull",
    "enemy_glub_evo",
    "enemy_armabee_evo",
    "enemy_goleling",
    "enemy_alpaking",
    "enemy_alt_black",
    "enemy_black_4",
  ],
  4: [
    "enemy_alt_red",
    "enemy_mushnub_evo",
    "enemy_goleling_evo",
    "enemy_alpaking_evo",
    "enemy_mushroom_king",
    "enemy_giant",
    "enemy_orc",
    "enemy_squidle",
    "enemy_ghost_skull",
    "enemy_alt_blue",
    "enemy_armabee_evo",
    "enemy_yeti",
  ],
  5: [
    "enemy_alt_red",
    "enemy_mushroom_king",
    "enemy_giant",
    "enemy_goleling_evo",
    "enemy_alpaking_evo",
    "enemy_mushnub_evo",
    "enemy_armabee_evo",
    "enemy_glub_evo",
    "enemy_ghost_skull",
    "enemy_orc",
    "enemy_alt_blue",
    "enemy_red_2",
  ],
};
