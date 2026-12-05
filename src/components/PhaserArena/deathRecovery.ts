import { gameStore } from "../../store/gameStore";
import { getShipIdleAnim, getShipScale } from "./playerHelpers";

/**
 * Context for death recovery (restore visibility, animation, physics after respawn).
 */
export interface DeathRecoveryContext {
  player: Phaser.Physics.Arcade.Sprite;
  deathNotified: boolean;
  setDeathNotified: (value: boolean) => void;
}

/**
 * Restore player visibility, animation, scale, and physics body after death notification.
 */
export function handleDeathRecovery(context: DeathRecoveryContext): void {
  const { player, deathNotified, setDeathNotified } = context;

  if (!deathNotified) {
    return;
  }

  setDeathNotified(false);

  if (player && player.scene) {
    player.setVisible(true);
    player.play(
      getShipIdleAnim(gameStore.getState().user?.shipChoice),
      true
    );
    player.setScale(
      getShipScale(gameStore.getState().user?.shipChoice)
    );
    const body = player.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.enable = true;
    }
  }
}