import { gameStore } from "../../store/gameStore";
import { getShipIdleAnim } from "./playerHelpers";
import { applyKeeperAppearanceToSprite } from "./keeperAppearanceVisuals";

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
    const store = gameStore.getState();
    player.setVisible(true);
    player.play(getShipIdleAnim(store.user?.shipChoice), true);
    applyKeeperAppearanceToSprite(
      player.scene,
      player,
      store.user?.shipChoice,
      store.keeperAppearance
    );
    const body = player.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.enable = true;
    }
  }
}