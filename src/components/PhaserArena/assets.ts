/**
 * Invisible sim sprites still need a Phaser texture key and a size for hitboxes.
 * No image files — generated in `preload`.
 */
export type SimTextureDef = {
  key: string;
  width: number;
  height: number;
};

export const ASSETS: SimTextureDef[] = [
  { key: "space_bg", width: 64, height: 64 },
  { key: "ship_player_1", width: 96, height: 96 },
  { key: "ship_player_2", width: 96, height: 96 },
  { key: "ship_player_3", width: 96, height: 96 },
  { key: "meteor_big", width: 96, height: 96 },
  { key: "meteor_small", width: 48, height: 48 },
  { key: "meteor_grey_big", width: 96, height: 96 },
  { key: "meteor_grey_small", width: 48, height: 48 },
  { key: "pickup_scrap", width: 40, height: 40 },
  { key: "pickup_tokens", width: 40, height: 40 },
  { key: "laser_blue", width: 16, height: 40 },
  { key: "mob_keeper19", width: 192, height: 64 },
  { key: "mob_keeper20", width: 192, height: 128 },
  // Enemy sim hitboxes — keys mirror `server/game/shared/enemyRoster.ts`
  { key: "enemy_blue_1", width: 80, height: 80 },
  { key: "enemy_red_2", width: 80, height: 80 },
  { key: "enemy_green_3", width: 80, height: 80 },
  { key: "enemy_black_4", width: 80, height: 80 },
  { key: "enemy_alt_blue", width: 80, height: 80 },
  { key: "enemy_alt_red", width: 80, height: 80 },
  { key: "enemy_alt_green", width: 80, height: 80 },
  { key: "enemy_alt_black", width: 80, height: 80 },
  { key: "enemy_mushnub", width: 80, height: 80 },
  { key: "enemy_pink_slime", width: 80, height: 80 },
  { key: "enemy_chicken", width: 80, height: 80 },
  { key: "enemy_frog", width: 80, height: 80 },
  { key: "enemy_glub", width: 80, height: 80 },
  { key: "enemy_fish", width: 80, height: 80 },
  { key: "enemy_birb", width: 80, height: 80 },
  { key: "enemy_cactoro", width: 80, height: 80 },
  { key: "enemy_armabee", width: 80, height: 80 },
  { key: "enemy_goleling", width: 80, height: 80 },
  { key: "enemy_alpaking", width: 80, height: 80 },
  { key: "enemy_goblin", width: 80, height: 80 },
  { key: "enemy_wizard", width: 80, height: 80 },
  { key: "enemy_orc", width: 80, height: 80 },
  { key: "enemy_squidle", width: 80, height: 80 },
  { key: "enemy_yeti", width: 80, height: 80 },
  { key: "enemy_ghost_skull", width: 80, height: 80 },
  { key: "enemy_mushnub_evo", width: 88, height: 88 },
  { key: "enemy_glub_evo", width: 88, height: 88 },
  { key: "enemy_armabee_evo", width: 88, height: 88 },
  { key: "enemy_goleling_evo", width: 88, height: 88 },
  { key: "enemy_alpaking_evo", width: 88, height: 88 },
  { key: "enemy_mushroom_king", width: 96, height: 96 },
  { key: "enemy_giant", width: 96, height: 96 },
  { key: "black_hole_1", width: 64, height: 64 },
  { key: "black_hole_2", width: 64, height: 64 },
  { key: "black_hole_3", width: 64, height: 64 },
  { key: "addon_shield_ring", width: 32, height: 32 },
  { key: "addon_rage_spikes", width: 32, height: 32 },
  { key: "addon_warp_haze", width: 32, height: 32 },
  { key: "addon_heal_aura", width: 32, height: 32 },
  { key: "addon_beam_fins", width: 32, height: 32 },
  { key: "addon_gravity_rings", width: 32, height: 32 },
  { key: "addon_haste_trails", width: 32, height: 32 },
];
