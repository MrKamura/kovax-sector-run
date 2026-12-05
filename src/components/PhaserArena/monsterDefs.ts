import {
  ENEMY_DISPLAY_NAMES,
  ENEMY_TEXTURE_KEYS,
  type EnemyTextureKey,
} from "../../../server/game/shared/enemyRoster";

/**
 * Enemy roster — display names for Phaser labels / Arena3D HUD.
 * Texture keys match server `enemyRoster` / enemy spawn; 3D meshes map via `monsterUrlForTextureKey`.
 */
export const MONSTER_DEFS: Record<
  string,
  { name: string; animKey?: string }
> = {
  ...Object.fromEntries(
    ENEMY_TEXTURE_KEYS.map((key: EnemyTextureKey) => [
      key,
      { name: ENEMY_DISPLAY_NAMES[key] },
    ])
  ),
  mob_keeper19: { name: "Осколок", animKey: "mob_keeper19_idle" },
  mob_keeper20: { name: "Нульзор", animKey: "mob_keeper20_idle" },
};

export const PLAYER_MONSTER_CHOICES: Record<
  string,
  {
    spriteKey: "mob_keeper19" | "mob_keeper20";
    idleAnim: string;
    attackAnim: string;
    blindAnim: string;
    speedMultiplier: number;
    scale: number;
    eyeOffset: { x: number; y: number };
  }
> = {
  keeper19: {
    spriteKey: "mob_keeper19",
    idleAnim: "mob_keeper19_idle",
    attackAnim: "mob_keeper19_attack",
    blindAnim: "mob_keeper19_blind",
    speedMultiplier: 1.15,
    scale: 0.8,
    eyeOffset: { x: 0, y: -34 },
  },
  keeper20: {
    spriteKey: "mob_keeper20",
    idleAnim: "mob_keeper20_idle",
    attackAnim: "mob_keeper20_attack",
    blindAnim: "mob_keeper20_blind",
    speedMultiplier: 0.9,
    scale: 0.62,
    eyeOffset: { x: 6, y: -42 },
  },
};
