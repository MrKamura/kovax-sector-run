import * as Phaser from "phaser";
import { gameStore } from "../../store/gameStore";
import {
  getShipScale,
  getShipSpeedMultiplier,
  getSkinRotationOffset,
  getLevelSpeedMultiplier,
  getLevelScale,
} from "./playerHelpers";
import { MOVE_SPEED } from "./constants";

/**
 * Context for syncing player state from store (health, level scale, server position).
 */
export interface PlayerStateSyncContext {
  player: Phaser.Physics.Arcade.Sprite;
  health: number;
  maxHealth: number;
  setHealth: (value: number) => void;
  setMaxHealth: (value: number) => void;
  appliedLevelScale: number;
  setAppliedLevelScale: (value: number) => void;
  playerSpeedMultiplier: number;
  setPlayerSpeedMultiplier: (value: number) => void;
  aimRotation: number;
  setAimRotation: (value: number) => void;
  appliedServerPosition: boolean;
  setAppliedServerPosition: (value: boolean) => void;
}

/**
 * Sync player health, level scale, and server position from store state.
 * Called after chat focus check, before input movement.
 */
export function handlePlayerStateSync(context: PlayerStateSyncContext): void {
  const {
    player,
    health,
    maxHealth,
    setHealth,
    setMaxHealth,
    appliedLevelScale,
    setAppliedLevelScale,
    playerSpeedMultiplier,
    setPlayerSpeedMultiplier,
    aimRotation,
    setAimRotation,
    appliedServerPosition,
    setAppliedServerPosition,
  } = context;

  const playerState = gameStore.getState().player;
  if (!playerState) {
    return;
  }

  setHealth(playerState.health ?? health);
  setMaxHealth(playerState.maxHealth ?? maxHealth);

  const level = playerState.level ?? 1;
  const choice = gameStore.getState().user?.shipChoice;
  const desiredLevelScale = getLevelScale(level);

  if (Math.abs(desiredLevelScale - appliedLevelScale) > 0.0001) {
    setAppliedLevelScale(desiredLevelScale);
    player.setScale(getShipScale(choice) * desiredLevelScale);
    setPlayerSpeedMultiplier(
      getShipSpeedMultiplier(choice) * getLevelSpeedMultiplier(level)
    );
    player.setMaxVelocity(MOVE_SPEED * playerSpeedMultiplier);
    // Keep aiming rotation stable; only adjust skin offset.
    player.setRotation(aimRotation + getSkinRotationOffset(choice));
    const radius =
      Math.max(player.displayWidth, player.displayHeight) * 0.35;
    const body = player.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.setCircle(radius);
      body.setOffset(
        player.displayWidth / 2 - radius,
        player.displayHeight / 2 - radius
      );
    }
  }

  if (!appliedServerPosition && playerState.lastPositionAt) {
    player.setPosition(playerState.posX, playerState.posY);
    setAimRotation(playerState.rotation ?? aimRotation);
    player.setRotation(
      aimRotation + getSkinRotationOffset(gameStore.getState().user?.shipChoice)
    );
    setAppliedServerPosition(true);
  }
}