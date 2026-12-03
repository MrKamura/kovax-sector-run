/**
 * Thin helpers for update()-loop remote/enemy presentation.
 * Remote interpolation logic lives in remotePlayers.ts — re-export to avoid duplication.
 */
export {
  interpolateRemotePlayers,
  type InterpolateRemotePlayersContext,
} from "./remotePlayers";

import type Phaser from "phaser";

/**
 * Per-enemy depth + HP/name bar refresh inside the enemies group iterate.
 */
export function updateEnemyDepthAndHealth(ctx: {
  sprite: Phaser.Physics.Arcade.Sprite;
  updateEnemyHealthBar: (sprite: Phaser.Physics.Arcade.Sprite) => void;
  updateEnemyNameText: (sprite: Phaser.Physics.Arcade.Sprite) => void;
}): void {
  const { sprite, updateEnemyHealthBar, updateEnemyNameText } = ctx;
  sprite.setDepth(sprite.y);
  updateEnemyHealthBar(sprite);
  updateEnemyNameText(sprite);
}
