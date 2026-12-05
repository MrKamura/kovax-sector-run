import * as Phaser from "phaser";
import { gameStore } from "../../store/gameStore";
import { syncAuraPosition } from "./keeperAppearanceVisuals";

/**
 * Context for final sync at end of update().
 */
export interface FinalSyncContext {
  player: Phaser.Physics.Arcade.Sprite;
  background?: Phaser.GameObjects.TileSprite;
  healthBar?: Phaser.GameObjects.Graphics;
  playerNameText?: Phaser.GameObjects.Text;
  fpsText?: Phaser.GameObjects.Text;
  arena3dEnabled: boolean;
  formatPilotName: (nickname: string, level: number) => string;
  audioManager: {
    updateVolumes: (state: any) => void;
  };
  publishArena3DFrame: () => void;
  game: Phaser.Game;
}

/**
 * Final sync at end of update(): background tile, depth, healthBar, nameText, FPS, audio.
 */
export function handleFinalSync(context: FinalSyncContext): void {
  const {
    player,
    background,
    healthBar,
    playerNameText,
    fpsText,
    arena3dEnabled,
    formatPilotName,
    audioManager,
    publishArena3DFrame,
    game,
  } = context;

  // Background tile scroll (only when 3D is off)
  if (background && !arena3dEnabled) {
    const body = player.body as Phaser.Physics.Arcade.Body;
    background.tilePositionX += body.velocity.x * 0.01;
    background.tilePositionY += body.velocity.y * 0.01;
  }

  // Player depth
  player.setDepth(player.y);

  // Health bar position and depth (only when 3D is off)
  if (healthBar && !arena3dEnabled) {
    healthBar.setPosition(player.x, player.y - 60);
    healthBar.setDepth(player.depth + 3);
  }

  // Aura position
  syncAuraPosition(player);

  // Player name text (only when 3D is off)
  if (playerNameText && !arena3dEnabled) {
    const nickname = gameStore.getState().user?.nickname ?? "";
    const level = gameStore.getState().player?.level ?? 1;
    playerNameText.setText(formatPilotName(nickname, level));
    playerNameText.setPosition(player.x, player.y - 68);
    playerNameText.setDepth(player.depth + 4);
  }

  // FPS text (only when 3D is off)
  if (fpsText && !arena3dEnabled) {
    fpsText.setText(`FPS: ${Math.round(game.loop.actualFps)}`);
  }

  // Audio volumes
  audioManager.updateVolumes(gameStore.getState());

  // Publish Arena3D frame
  publishArena3DFrame();
}