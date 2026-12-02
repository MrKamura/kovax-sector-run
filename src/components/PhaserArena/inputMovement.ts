import { gameStore } from "../../store/gameStore";
import {
  getAccelerationParams,
  getFuryParams,
} from "../../../server/game/shared/mutation";
import {
  getShipBlindAnim,
  getShipScale,
  getSkinRotationOffset,
} from "./playerHelpers";
import * as Phaser from "phaser";

/**
 * Context type for input and movement handling in the Phaser scene.
 * Provides access to player state, movement controls, and game mechanics.
 */
export interface InputMovementContext {
  player: Phaser.Physics.Arcade.Sprite;
  playerSpeedMultiplier: number;
  appliedLevelScale: number;
  aimRotation: number;
  invulnerableUntil: number;
  health: number;
  maxHealth: number;
  lastHoleUseAt: number;
  blackHoleSprites: Map<string, { sprite: any; countdownLabel: any }>;
  mobileState: {
    enabled: boolean;
    joystickX: number;
    joystickY: number;
    fireHeld: boolean;
    fireJustPressed: boolean;
    fireRepeatMs: number;
  };
  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null;
  wasd: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  } | null;
  lastWorldGravityPits: Array<{
    x: number;
    y: number;
    radius: number;
    expiresAt: number;
    ownerUserId?: string;
  }> | null;
  healthBar?: any;
  furyFlameEmitter?: any;
  isInvulnerable: () => boolean;
  isChatInputFocused: () => boolean;
  isInsideAnyGravityPitExcludingOwner: (
    pits: any,
    x: number,
    y: number,
    excludeOwnerId: string | number | null
  ) => boolean;
  isInsideSafeZone: (zone: any, x: number, y: number) => boolean;
  lastWorldSafeZone: any;
  onUseBlackHole: (holeId: string) => void;
  lowHealthBarPulseTween?: Phaser.Tweens.Tween;
  lowHealthBarPulseTweenIsPlaying?: () => boolean;
  tweens?: Phaser.Tweens.TweenManager;
  deathNotified: boolean;
  socket?: WebSocket;
}

/**
 * Constants for movement and game mechanics
 */
const MOVE_SPEED = 180;
const SpaceArenaScene = {
  LOW_HEALTH_THRESHOLD: 0.4,
  LOW_HEALTH_SPEED_BOOST: 1.8,
} as const;

/**
 * Handles input and movement logic for the player.
 * This function extracts and centralizes all movement-related code from update().
 */
export function handleInputMovement(context: InputMovementContext): number {
  let { aimRotation } = context;

  const {
    player,
    playerSpeedMultiplier,
    appliedLevelScale,
    health,
    maxHealth,
    lastHoleUseAt,
    blackHoleSprites,
    mobileState,
    cursors,
    wasd,
    lastWorldGravityPits,
    healthBar,
    furyFlameEmitter,
    isChatInputFocused,
    isInsideAnyGravityPitExcludingOwner,
    isInsideSafeZone,
    lastWorldSafeZone,
    onUseBlackHole,
    lowHealthBarPulseTween,
    lowHealthBarPulseTweenIsPlaying,
    tweens,
    deathNotified,
    socket,
  } = context;

  const now = Date.now();

  // Safe zone: update store so skills are disabled when inside
  const zone = lastWorldSafeZone;
  const zoneActive = zone && (zone.expiresAt ?? 0) > now;
  const inSafeZone = zoneActive && isInsideSafeZone(zone, player.x, player.y);
  gameStore.getState().setPlayerInSafeZone(!!inSafeZone);

  // Chat focus: freeze local movement (parent may also early-return)
  if (isChatInputFocused()) {
    player.setVelocity(0, 0);
    return aimRotation;
  }

  // Player death handling
  const playerState = gameStore.getState().player;
  if (playerState && playerState.health <= 0) {
    if (
      gameStore.getState().pendingRespawn &&
      socket?.readyState === WebSocket.OPEN
    ) {
      const vengeanceTarget = gameStore.getState().vengeanceRespawnTargetUserId;
      if (vengeanceTarget != null && Number.isFinite(vengeanceTarget)) {
        socket.send(
          JSON.stringify({
            type: "respawn_vengeance",
            killedByUserId: vengeanceTarget,
          })
        );
      } else {
        socket.send(JSON.stringify({ type: "respawn" }));
      }
      gameStore.getState().clearRespawnRequest();
    }
    if (!deathNotified && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "player_dead" }));
      // We can't update deathNotified here as it's passed from parent
    }
    if (!player) {
      return aimRotation;
    }
    const playerRef = player;
    if (playerRef && playerRef.scene) {
      playerRef.setVelocity(0, 0);
      playerRef.setVisible(true);
      playerRef.play(getShipBlindAnim(gameStore.getState().user?.shipChoice), true);
      const body = playerRef.body as Phaser.Physics.Arcade.Body | null;
      if (body) {
        body.enable = false;
      }
    }
    return aimRotation;
  }

  // Movement controls
  const left = cursors?.left.isDown || wasd?.left.isDown;
  const right = cursors?.right.isDown || wasd?.right.isDown;
  const up = cursors?.up.isDown || wasd?.up.isDown;
  const down = cursors?.down.isDown || wasd?.down.isDown;

  const joystickActive =
    mobileState.enabled &&
    (Math.abs(mobileState.joystickX) > 0.12 || Math.abs(mobileState.joystickY) > 0.12);

  const movementSpeedActive =
    gameStore.getState().activeSkillEffect?.skillId === "movement_speed_5s" &&
    (gameStore.getState().activeSkillEffect?.expiresAt ?? 0) > now;
  const accelerationLevel = movementSpeedActive
    ? Math.max(1, gameStore.getState().player?.mutations?.skillLevels?.movement_speed_5s ?? 1)
    : 0;
  const movementSpeedBoost = movementSpeedActive
    ? getAccelerationParams(accelerationLevel).speedMultiplier
    : 1;

  const myUserId = gameStore.getState().user?.id ?? null;
  const inGravityPit = isInsideAnyGravityPitExcludingOwner(
    lastWorldGravityPits,
    player.x,
    player.y,
    myUserId != null ? String(myUserId) : null
  );
  const gravityPitFactor = inGravityPit ? 0.35 : 1;
  const healthRatio = maxHealth > 0 ? health / maxHealth : 1;
  const inLowHealth = health > 0 && healthRatio < SpaceArenaScene.LOW_HEALTH_THRESHOLD;
  const lowHealthSpeedBoost = inLowHealth
    ? SpaceArenaScene.LOW_HEALTH_SPEED_BOOST
    : 1;

  if (healthBar && lowHealthBarPulseTween && tweens) {
    if (inLowHealth) {
      if (!lowHealthBarPulseTweenIsPlaying || !lowHealthBarPulseTweenIsPlaying()) {
        lowHealthBarPulseTween.remove();
        tweens.add({
          targets: healthBar,
          scale: 1.14,
          alpha: 0.88,
          duration: 420,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }
    } else {
      lowHealthBarPulseTween.remove();
      healthBar.setScale(1);
      healthBar.setAlpha(1);
    }
  }

  if (!player) {
    return aimRotation;
  }

  const body = player.body as Phaser.Physics.Arcade.Body | null;
  if (!body) {
    return aimRotation;
  }

  player.setMaxVelocity(
    MOVE_SPEED * playerSpeedMultiplier * movementSpeedBoost * gravityPitFactor * lowHealthSpeedBoost
  );

  // Fury skill: increase keeper size for duration; restore when effect ends
  const furyActive =
    gameStore.getState().activeSkillEffect?.skillId === "fury_7s" &&
    (gameStore.getState().activeSkillEffect?.expiresAt ?? 0) > now;
  const furyLevel = furyActive
    ? Math.max(1, gameStore.getState().player?.mutations?.skillLevels?.fury_7s ?? 1)
    : 0;
  const furySizeMult = furyActive ? getFuryParams(furyLevel).sizeMult : 1;
  const choice = gameStore.getState().user?.shipChoice;
  const baseScale = getShipScale(choice) * appliedLevelScale;
  const furyScale = baseScale * furySizeMult;
  player.setScale(furyScale);
  if (body) {
    const radius =
      Math.max(player.displayWidth, player.displayHeight) * 0.35;
    body.setCircle(radius);
    body.setOffset(
      player.displayWidth / 2 - radius,
      player.displayHeight / 2 - radius
    );
  }
  // Red flame particle effect around player during Fury
  if (furyFlameEmitter) {
    if (furyActive) {
      furyFlameEmitter.setPosition(player.x, player.y);
      furyFlameEmitter.setDepth(player.depth + 1);
      if (!furyFlameEmitter.emitting) {
        furyFlameEmitter.start();
      }
    } else {
      if (furyFlameEmitter.emitting) {
        furyFlameEmitter.stop();
      }
    }
  }

  let inputX = 0;
  let inputY = 0;
  let speed = 0;

  if (joystickActive) {
    inputX = mobileState.joystickX;
    inputY = mobileState.joystickY;
    const mag = Math.min(1, Math.sqrt(inputX * inputX + inputY * inputY));
    speed =
      MOVE_SPEED *
      playerSpeedMultiplier *
      movementSpeedBoost *
      gravityPitFactor *
      lowHealthSpeedBoost *
      mag;
  } else {
    inputX = (right ? 1 : 0) + (left ? -1 : 0);
    inputY = (down ? 1 : 0) + (up ? -1 : 0);
    speed =
      MOVE_SPEED *
      playerSpeedMultiplier *
      movementSpeedBoost *
      gravityPitFactor *
      lowHealthSpeedBoost;
  }

  const moving = inputX !== 0 || inputY !== 0;
  if (moving) {
    const vec = new Phaser.Math.Vector2(inputX, inputY);
    if (!joystickActive) {
      vec.normalize();
    } else if (vec.length() > 1) {
      vec.normalize();
    }
    vec.scale(speed);
    player.setVelocity(vec.x, vec.y);
    const rotation = vec.angle() + Math.PI / 2;
    aimRotation = rotation;
    player.setRotation(
      rotation + getSkinRotationOffset(gameStore.getState().user?.shipChoice)
    );
  } else {
    player.setVelocity(0, 0);
  }

  // Black hole interaction
  for (const [holeId, entry] of Array.from(blackHoleSprites.entries())) {
    const dist = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      entry.sprite.x,
      entry.sprite.y
    );
    if (dist < 70 && now - lastHoleUseAt > 1200) {
      onUseBlackHole(holeId);
      break;
    }
  }

  return aimRotation;
}
