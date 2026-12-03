import type Phaser from "phaser";
import type { WorldState } from "./types";
import { gameStore } from "../../store/gameStore";
import { getContinuousBeamParams } from "../../../server/game/shared/mutation";
import {
  getShipAttackAnim,
  getShipIdleAnim,
  getShipScale,
} from "./playerHelpers";

/**
 * Context type for local combat fire handling.
 * Provides access to player, shooting mechanics, and game state.
 */
export interface LocalCombatFireContext {
  Phaser: typeof Phaser;
  player: Phaser.Physics.Arcade.Sprite;
  lasers: Phaser.Physics.Arcade.Group | undefined;
  lastFiringAt: number;
  lastContinuousLaserAt: number;
  lastContinuousLaserHitAt: number;
  continuousLaserBeams: Phaser.GameObjects.Graphics[];
  setLastFiringAt: (time: number) => void;
  setLastContinuousLaserHitAt: (time: number) => void;
  aimRotation: number;
  enemies: Phaser.Physics.Arcade.Group | undefined;
  otherPlayersGroup: Phaser.Physics.Arcade.Group | undefined;
  mobileState: {
    enabled: boolean;
    fireJustPressed: boolean;
    fireHeld: boolean;
    fireRepeatMs: number;
  };
  spaceKey: Phaser.Input.Keyboard.Key | undefined;
  physics: Phaser.Physics.Arcade.ArcadePhysics;
  add: Phaser.GameObjects.GameObjectFactory;
  tweens: Phaser.Tweens.TweenManager;
  audioManager: {
    playLaserSound: () => void;
    playEnemyHitSound: () => void;
    startContinuousLaserSound: (volume: number) => void;
    stopContinuousLaserSound: () => void;
  };
  isChatInputFocused: () => boolean;
  isInvulnerable: () => boolean;
  isInsideSafeZone: (zone: WorldState["safeZone"], x: number, y: number) => boolean;
  lastWorldSafeZone: WorldState["safeZone"];
  sendWorldAction: (action: string, payload: any) => void;
}

/**
 * Handles local combat fire logic including regular shots and continuous laser.
 * This function extracts all shooting-related code from update() for better modularity.
 */
export function handleLocalCombatFire(context: LocalCombatFireContext): void {
  const {
    Phaser,
    player,
    lasers,
    lastFiringAt,
    lastContinuousLaserAt,
    lastContinuousLaserHitAt,
    continuousLaserBeams,
    aimRotation,
    enemies,
    otherPlayersGroup,
    mobileState,
    spaceKey,
    physics,
    add,
    tweens,
    audioManager,
    isChatInputFocused,
    isInvulnerable,
    isInsideSafeZone,
    lastWorldSafeZone,
    sendWorldAction,
  } = context;

  const now = Date.now();
  const activeSkill = gameStore.getState().activeSkillEffect;

  // Expire active skill effects if they've elapsed
  if (activeSkill && now >= activeSkill.expiresAt) {
    gameStore.getState().setActiveSkillEffect(null);
  }

  // Handle regular shots (single shots with space key)
  const fireFromMobile =
    mobileState.enabled &&
    (mobileState.fireJustPressed ||
      (mobileState.fireHeld &&
        now - lastFiringAt > mobileState.fireRepeatMs));

  const fireFromKeyboard =
    spaceKey && Phaser.Input.Keyboard.JustDown(spaceKey);

  if (fireFromMobile || fireFromKeyboard) {
    if (isChatInputFocused()) {
      return;
    }
    // While immune, you cannot shoot.
    if (isInvulnerable()) {
      mobileState.fireJustPressed = false;
      return;
    }
    // In safe zone, you cannot shoot. Recompute at fire time (current position) and also respect store.
    const zoneNow = lastWorldSafeZone;
    const zoneActiveNow = zoneNow && (zoneNow.expiresAt ?? 0) > Date.now();
    const inSafeZoneNow =
      zoneActiveNow &&
      isInsideSafeZone(zoneNow, player.x, player.y);
    if (inSafeZoneNow || gameStore.getState().playerInSafeZone) {
      mobileState.fireJustPressed = false;
      return;
    }

    // Regular shots do not consume energy; only skills do.
    const laser = lasers?.create(
      player.x,
      player.y,
      "laser_blue"
    ) as Phaser.Physics.Arcade.Image | null;
    if (laser) {
      const choice = gameStore.getState().user?.shipChoice;
      const tint = choice === "keeper20" ? 0xffa500 : 0xff3b3b;
      laser.setRotation(aimRotation);
      laser.setScale(0.7);
      laser.setTint(tint);
      const angle = aimRotation - Math.PI / 2;
      const laserBody = laser.body as Phaser.Physics.Arcade.Body;
      physics.velocityFromRotation(angle, 520, laserBody.velocity);
    }

    context.setLastFiringAt(Date.now());
    // Play the eye-laser animation briefly, then revert to tentacle idle.
    const choice = gameStore.getState().user?.shipChoice;
    const attackKey = getShipAttackAnim(choice);
    const idleKey = getShipIdleAnim(choice);
    player.play(attackKey, true);
    player.once(`animationcomplete-${attackKey}`, () => {
      // Only revert if still alive and still on the same form.
      if (!player || !player.active) {
        return;
      }
      const currentChoice = gameStore.getState().user?.shipChoice;
      const health = player.getData("health") as number | undefined;
      if (
        (health ?? 0) > 0 &&
        getShipIdleAnim(currentChoice) === idleKey
      ) {
        player.play(idleKey, true);
      }
    });

    const flashOffset = new Phaser.Math.Vector2(0, -28);
    // Rotate by aimRotation (laser direction), not visual skin rotation.
    // Otherwise the flash appears offset (~45°) from the actual laser.
    flashOffset.rotate(aimRotation);
    const flash = add
      .circle(
        player.x + flashOffset.x,
        player.y + flashOffset.y,
        10,
        0x8ed5ff,
        0.9
      )
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(player.depth + 2);
    tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.6,
      duration: 140,
      ease: "Sine.out",
      onComplete: () => flash.destroy(),
    });

    audioManager.playLaserSound();
    mobileState.fireJustPressed = false;
  }

  // Handle continuous laser beam
  const isContinuousLaser =
    activeSkill?.skillId === "continuous_laser" &&
    now < (activeSkill?.expiresAt ?? 0);
  const beamLevel = isContinuousLaser
    ? Math.max(1, gameStore.getState().player?.mutations?.skillLevels?.continuous_laser ?? 1)
    : 0;
  const beamParams = beamLevel >= 1 ? getContinuousBeamParams(beamLevel) : null;

  if (!isContinuousLaser || !beamParams) {
    continuousLaserBeams.forEach((g) => g.destroy());
    continuousLaserBeams.length = 0;
    audioManager.stopContinuousLaserSound();
  } else {
    const { beamCount, damageMultiplier } = beamParams;
    const spreadAngles =
      beamCount === 1
        ? [0]
        : beamCount === 2
        ? [-0.2, 0.2]
        : beamCount === 3
        ? [-0.25, 0, 0.25]
        : [-0.35, -0.175, 0, 0.175, 0.35].slice(0, beamCount);
    const choice = gameStore.getState().user?.shipChoice;
    const tint = choice === "keeper20" ? 0xffa500 : 0xff3b3b;
    const beamAngle = aimRotation - Math.PI / 2;
    const beamLength = 520;
    const beamWidth = 6;

    if (continuousLaserBeams.length !== beamCount) {
      continuousLaserBeams.forEach((g) => g.destroy());
      continuousLaserBeams.length = 0;
    }

    if (continuousLaserBeams.length === 0) {
      for (let i = 0; i < beamCount; i++) {
        const g = add.graphics();
        g.fillStyle(tint, beamCount > 1 ? 0.85 - i * 0.04 : 0.95);
        g.fillRect(0, -beamWidth / 2, beamLength, beamWidth);
        g.setBlendMode(Phaser.BlendModes.ADD);
        g.setDepth((player?.depth ?? 0) + 1);
        continuousLaserBeams.push(g);
      }
      player.play(getShipAttackAnim(choice), true);
      if (typeof window !== "undefined") {
        const vol = gameStore.getState().sfxVolume ?? 0.55;
        const sfxVol = Math.max(0, Math.min(1, vol));
        audioManager.startContinuousLaserSound(sfxVol);
      }
    }

    const flashOffset = new Phaser.Math.Vector2(0, -28);
    flashOffset.rotate(aimRotation);
    const beamOriginX = player.x + flashOffset.x;
    const beamOriginY = player.y + flashOffset.y;

    spreadAngles.forEach((spread, i) => {
      const g = continuousLaserBeams[i];
      if (!g) return;
      g.setPosition(beamOriginX, beamOriginY);
      g.setRotation(beamAngle + spread);
      g.setDepth((player?.depth ?? 0) + 1);
      g.setVisible(true);
    });

    const CONTINUOUS_LASER_HIT_INTERVAL_MS = 200;
    const beamHalfWidth = 18;
    if (
      now - lastContinuousLaserHitAt >=
      CONTINUOUS_LASER_HIT_INTERVAL_MS
    ) {
      context.setLastContinuousLaserHitAt(now);
      const baseDamage = gameStore.getState().player?.damage ?? 18;
      const damage = Math.floor(baseDamage * damageMultiplier);

      if (beamCount > 1) {
        const pointInAnyBeam = (px: number, py: number) => {
          for (const spread of spreadAngles) {
            const angle = beamAngle + spread;
            const cos = Math.cos(-angle);
            const sin = Math.sin(-angle);
            const lx = (px - beamOriginX) * cos - (py - beamOriginY) * sin;
            const ly = (px - beamOriginX) * sin + (py - beamOriginY) * cos;
            if (
              lx >= 0 &&
              lx <= beamLength &&
              Math.abs(ly) <= beamHalfWidth
            )
              return true;
          }
          return false;
        };

        enemies?.children.iterate((child) => {
          const enemy = child as Phaser.Physics.Arcade.Sprite;
          if (!enemy.active || !pointInAnyBeam(enemy.x, enemy.y))
            return true;
          const enemyId = enemy.getData("id") as number | undefined;
          if (enemyId != null) {
            sendWorldAction("enemy_hit", {
              enemyId,
              damage,
              continuousLaser: true,
            });
            audioManager.playEnemyHitSound();
          }
          return true;
        });

        otherPlayersGroup?.children.iterate((child) => {
          const other = child as Phaser.Physics.Arcade.Sprite;
          if (!other.active || !pointInAnyBeam(other.x, other.y))
            return true;
          const targetUserId = other.getData("userId") as
            | number
            | undefined;
          if (targetUserId != null) {
            sendWorldAction("player_hit", {
              targetUserId,
              damage,
              continuousLaser: true,
            });
            audioManager.playEnemyHitSound();
          }
          return true;
        });
      } else {
        const cos = Math.cos(-beamAngle);
        const sin = Math.sin(-beamAngle);
        const pointInBeam = (px: number, py: number) => {
          const lx = (px - beamOriginX) * cos - (py - beamOriginY) * sin;
          const ly = (px - beamOriginX) * sin + (py - beamOriginY) * cos;
          return (
            lx >= 0 && lx <= beamLength && Math.abs(ly) <= beamHalfWidth
          );
        };

        enemies?.children.iterate((child) => {
          const enemy = child as Phaser.Physics.Arcade.Sprite;
          if (!enemy.active || !pointInBeam(enemy.x, enemy.y)) return true;
          const enemyId = enemy.getData("id") as number | undefined;
          if (enemyId != null) {
            sendWorldAction("enemy_hit", {
              enemyId,
              damage,
              continuousLaser: true,
            });
            audioManager.playEnemyHitSound();
          }
          return true;
        });

        otherPlayersGroup?.children.iterate((child) => {
          const other = child as Phaser.Physics.Arcade.Sprite;
          if (!other.active || !pointInBeam(other.x, other.y)) return true;
          const targetUserId = other.getData("userId") as
            | number
            | undefined;
          if (targetUserId != null) {
            sendWorldAction("player_hit", {
              targetUserId,
              damage,
              continuousLaser: true,
            });
            audioManager.playEnemyHitSound();
          }
          return true;
        });
      }
    }
  }
}
