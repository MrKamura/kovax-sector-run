import { gameStore } from "../../store/gameStore";
import { syncAuraPosition } from "./keeperAppearanceVisuals";
import { handleSkillEffectsTick } from "./skillEffectsTick";

/**
 * Context for minimal update during chat focus or exit countdown.
 */
export interface ChatExitMinimalUpdateContext {
  player: Phaser.Physics.Arcade.Sprite;
  healthBar?: Phaser.GameObjects.Graphics;
  playerNameText?: Phaser.GameObjects.Text;
  fpsText?: Phaser.GameObjects.Text;
  invulnerableUntil: number;
  invulnerableText?: Phaser.GameObjects.Text;
  speedBuffText?: Phaser.GameObjects.Text;
  healingBuffText?: Phaser.GameObjects.Text;
  furyBuffText?: Phaser.GameObjects.Text;
  teleportCastText?: Phaser.GameObjects.Text;
  teleportChannelGraphics?: Phaser.GameObjects.Graphics;
  setTeleportChannelGraphics: (g: Phaser.GameObjects.Graphics | undefined) => void;
  furyFlameEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  skillKeys?: Phaser.Input.Keyboard.Key[];
  isChatInputFocused: () => boolean;
  isInvulnerable: () => boolean;
  add: Phaser.GameObjects.GameObjectFactory;
  handleRemoteInterpolationAndEnemies: () => void;
  updateHealthBar: () => void;
  publishArena3DFrame: () => void;
  game: Phaser.Game;
}

/**
 * Minimal update when chat is focused or exit countdown is active.
 * Stops movement, updates HUD, skips combat/movement logic.
 */
export function handleChatExitMinimalUpdate(context: ChatExitMinimalUpdateContext): void {
  const {
    player,
    healthBar,
    playerNameText,
    fpsText,
    invulnerableUntil,
    invulnerableText,
    speedBuffText,
    healingBuffText,
    furyBuffText,
    teleportCastText,
    teleportChannelGraphics,
    setTeleportChannelGraphics,
    furyFlameEmitter,
    skillKeys,
    isChatInputFocused,
    isInvulnerable,
    add,
    handleRemoteInterpolationAndEnemies,
    updateHealthBar,
    publishArena3DFrame,
    game,
  } = context;

  // Stop movement
  player.setVelocity(0, 0);

  // Update remote players and enemies
  handleRemoteInterpolationAndEnemies();

  // Update health bar position and aura
  if (healthBar) {
    healthBar.setPosition(player.x, player.y - 60);
    syncAuraPosition(player);
    healthBar.setDepth(player.depth + 3);
    updateHealthBar();
  }

  // Update player name text
  if (playerNameText) {
    const nickname = gameStore.getState().user?.nickname ?? "";
    playerNameText.setText(nickname);
    playerNameText.setPosition(player.x, player.y - 68);
    playerNameText.setDepth(player.depth + 4);
  }

  // Update FPS text
  if (fpsText) {
    fpsText.setText(`FPS: ${Math.round(game.loop.actualFps)}`);
  }

  // Handle skill effects tick (buff timers, visuals)
  handleSkillEffectsTick({
    invulnerableUntil,
    invulnerableText,
    speedBuffText,
    healingBuffText,
    furyBuffText,
    teleportCastText,
    teleportChannelGraphics,
    setTeleportChannelGraphics,
    furyFlameEmitter,
    skillKeys,
    isChatInputFocused,
    isInvulnerable,
    player,
    add,
  });

  // Publish Arena3D frame
  publishArena3DFrame();
}