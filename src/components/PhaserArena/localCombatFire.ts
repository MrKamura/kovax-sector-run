import type Phaser from "phaser";
import type { WorldState } from "./types";
import { gameStore } from "../../store/gameStore";
import { getContinuousBeamParams } from "../../../server/game/shared/mutation";
import {
  getShipAttackAnim,
  getShipIdleAnim,
} from "./playerHelpers";

const WHIP_LENGTH = 520;
const WHIP_HALF_WIDTH = 18;
const TAP_WHIP_COUNT = 4;
const EXTEND_MS = 200;
const RETRACT_MS = 220;
const CONTINUOUS_LASER_HIT_INTERVAL_MS = 200;

export type WhipPoint = { x: number; y: number };

export type Arena3dWhipSegment = {
  points: WhipPoint[];
  color: number;
  opacity?: number;
  width?: number;
};

export type WhipStrikeState = {
  startedAt: number;
  aimRotation: number;
  originX: number;
  originY: number;
  tint: number;
  hitDone: boolean;
  spreads: number[];
};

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
  whipStrike: WhipStrikeState | null;
  setWhipStrike: (strike: WhipStrikeState | null) => void;
  continuousLaserSfxOn: boolean;
  setContinuousLaserSfxOn: (on: boolean) => void;
  setLastFiringAt: (time: number) => void;
  setLastContinuousLaserHitAt: (time: number) => void;
  aimRotation: number;
  enemies: Phaser.Physics.Arcade.Group | undefined;
  otherPlayersGroup: Phaser.Physics.Arcade.Group | undefined;
  asteroidSprites?: Map<number, Phaser.Physics.Arcade.Sprite>;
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
    playLightningCrackSound: () => void;
  };
  isChatInputFocused: () => boolean;
  isInvulnerable: () => boolean;
  isInsideSafeZone: (zone: WorldState["safeZone"], x: number, y: number) => boolean;
  lastWorldSafeZone: WorldState["safeZone"];
  sendWorldAction: (action: string, payload: Record<string, unknown>) => void;
  /** @deprecated Prefer setArena3dWhips — kept for legacy straight beams. */
  setArena3dBeamSegments?: (
    beams: Array<{
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      color: number;
    }>
  ) => void;
  setArena3dWhips?: (whips: Arena3dWhipSegment[]) => void;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x;
}

function tapSpreads(count: number): number[] {
  if (count <= 1) return [0];
  const half = (count - 1) / 2;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    // Tight fan — reads as one forked tail, not separate lashes.
    out.push(((i - half) / Math.max(1, half)) * 0.18);
  }
  return out;
}

function continuousSpreads(beamCount: number): number[] {
  return beamCount === 1
    ? [0]
    : beamCount === 2
      ? [-0.12, 0.12]
      : beamCount === 3
        ? [-0.14, 0, 0.14]
        : [-0.2, -0.1, 0, 0.1, 0.2].slice(0, beamCount);
}

type WrapTarget = WhipPoint & { dist: number; wrapR: number };

/** Nearby foes / asteroids in the forward cone — for Venom-style wrap paths. */
function collectWrapTargets(
  context: LocalCombatFireContext,
  originX: number,
  originY: number,
  beamAngle: number,
  length: number,
  maxN: number
): WrapTarget[] {
  const found: WrapTarget[] = [];
  const consider = (x: number, y: number, wrapR: number) => {
    const dx = x - originX;
    const dy = y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist < 48 || dist > length * 1.05) return;
    let dAng = Math.atan2(dy, dx) - beamAngle;
    while (dAng > Math.PI) dAng -= Math.PI * 2;
    while (dAng < -Math.PI) dAng += Math.PI * 2;
    if (Math.abs(dAng) > 0.85) return;
    found.push({ x, y, dist, wrapR });
  };

  context.enemies?.children.iterate((child) => {
    const e = child as Phaser.Physics.Arcade.Sprite;
    if (e?.active) consider(e.x, e.y, 26);
    return true;
  });
  context.otherPlayersGroup?.children.iterate((child) => {
    const o = child as Phaser.Physics.Arcade.Sprite;
    if (o?.active) consider(o.x, o.y, 28);
    return true;
  });
  if (context.asteroidSprites) {
    for (const rock of context.asteroidSprites.values()) {
      if (!rock?.active) continue;
      const scale =
        typeof rock.scaleX === "number" && Number.isFinite(rock.scaleX)
          ? rock.scaleX
          : 1;
      // Asteroids are bulkier — coil farther out so the wrap reads clearly.
      consider(rock.x, rock.y, 34 + scale * 22);
    }
  }

  found.sort((a, b) => a.dist - b.dist);
  return found.slice(0, Math.max(1, maxN));
}

/**
 * Build curved control points from a shared rear root toward aim.
 * If a target is present, path coils around it (окутывание).
 */
export function buildWhipPoints(
  originX: number,
  originY: number,
  angle: number,
  length: number,
  whipIndex: number,
  extendT: number,
  nowMs: number,
  /** Small lateral offset at the root so forks share one base. */
  rootOffset = 0,
  target: (WhipPoint & { wrapR?: number }) | null = null
): WhipPoint[] {
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const rootX = originX + nx * rootOffset;
  const rootY = originY + ny * rootOffset;
  const reach = Math.max(8, length * Math.max(0.02, extendT));
  const tipX = rootX + Math.cos(angle) * reach;
  const tipY = rootY + Math.sin(angle) * reach;
  const bend =
    Math.sin(nowMs * 0.01 + whipIndex * 1.4) *
    (10 + whipIndex * 2.5) *
    (0.25 + extendT * 0.55);
  const bend2 =
    Math.cos(nowMs * 0.008 + whipIndex * 1.9) *
    (7 + whipIndex * 1.8) *
    (0.25 + extendT * 0.55);
  const straight: WhipPoint[] = [
    { x: rootX, y: rootY },
    {
      x: rootX + (tipX - rootX) * 0.3 + nx * bend,
      y: rootY + (tipY - rootY) * 0.3 + ny * bend,
    },
    {
      x: rootX + (tipX - rootX) * 0.65 + nx * -bend2,
      y: rootY + (tipY - rootY) * 0.65 + ny * -bend2,
    },
    { x: tipX, y: tipY },
  ];

  if (!target || extendT < 0.12) return straight;

  const dx = target.x - rootX;
  const dy = target.y - rootY;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > reach * 1.2) return straight;

  const baseWrap = target.wrapR ?? 26;
  const wrapR = baseWrap + (whipIndex % 4) * 7;
  const spin = nowMs * 0.0055 + whipIndex * 1.55;
  const wrap: WhipPoint[] = [
    { x: rootX, y: rootY },
    {
      x: rootX + dx * 0.32 + nx * bend * 0.35,
      y: rootY + dy * 0.32 + ny * bend * 0.35,
    },
    {
      x: target.x + Math.cos(spin) * wrapR,
      y: target.y + Math.sin(spin) * wrapR,
    },
    {
      x: target.x + Math.cos(spin + 1.35) * wrapR * 0.92,
      y: target.y + Math.sin(spin + 1.35) * wrapR * 0.92,
    },
    {
      x: target.x + Math.cos(spin + 2.55) * wrapR * 0.55,
      y: target.y + Math.sin(spin + 2.55) * wrapR * 0.55,
    },
  ];

  // Ease from straight lash into the coil as the whip extends.
  const blend = Math.min(1, Math.max(0, (extendT - 0.12) / 0.55));
  const n = Math.max(straight.length, wrap.length);
  const out: WhipPoint[] = [];
  for (let i = 0; i < n; i++) {
    const sa = straight[Math.min(i, straight.length - 1)];
    const wa = wrap[Math.min(i, wrap.length - 1)];
    out.push({
      x: sa.x + (wa.x - sa.x) * blend,
      y: sa.y + (wa.y - sa.y) * blend,
    });
  }
  return out;
}

function pointInWhipLane(
  px: number,
  py: number,
  originX: number,
  originY: number,
  angle: number,
  length: number,
  halfWidth: number
): boolean {
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const lx = (px - originX) * cos - (py - originY) * sin;
  const ly = (px - originX) * sin + (py - originY) * cos;
  return lx >= 0 && lx <= length && Math.abs(ly) <= halfWidth;
}

function hitScanWhips(
  context: LocalCombatFireContext,
  originX: number,
  originY: number,
  beamAngle: number,
  spreads: number[],
  length: number,
  damage: number,
  continuousLaser: boolean
): void {
  const { enemies, otherPlayersGroup, sendWorldAction, audioManager } = context;
  const inAny = (px: number, py: number) => {
    for (const spread of spreads) {
      if (
        pointInWhipLane(
          px,
          py,
          originX,
          originY,
          beamAngle + spread,
          length,
          WHIP_HALF_WIDTH
        )
      ) {
        return true;
      }
    }
    return false;
  };

  enemies?.children.iterate((child) => {
    const enemy = child as Phaser.Physics.Arcade.Sprite;
    if (!enemy.active || !inAny(enemy.x, enemy.y)) return true;
    const enemyId = enemy.getData("id") as number | undefined;
    if (enemyId != null) {
      sendWorldAction("enemy_hit", {
        enemyId,
        damage,
        ...(continuousLaser ? { continuousLaser: true } : {}),
      });
      audioManager.playEnemyHitSound();
    }
    return true;
  });

  otherPlayersGroup?.children.iterate((child) => {
    const other = child as Phaser.Physics.Arcade.Sprite;
    if (!other.active || !inAny(other.x, other.y)) return true;
    const targetUserId = other.getData("userId") as number | undefined;
    if (targetUserId != null) {
      sendWorldAction("player_hit", {
        targetUserId,
        damage,
        ...(continuousLaser ? { continuousLaser: true } : {}),
      });
      audioManager.playEnemyHitSound();
    }
    return true;
  });
}

function clearPhaserBeamGraphics(context: LocalCombatFireContext): void {
  context.continuousLaserBeams.forEach((g) => g.destroy());
  context.continuousLaserBeams.length = 0;
}

function publishWhips(
  context: LocalCombatFireContext,
  whips: Arena3dWhipSegment[]
): void {
  context.setArena3dWhips?.(whips);
  context.setArena3dBeamSegments?.([]);
}

function setAttackLean(
  player: Phaser.Physics.Arcade.Sprite,
  lean: number
): void {
  player.setData("attackLean", Math.max(0, Math.min(1, lean)));
}

/**
 * Handles local combat fire: tap = Venom whip lash; continuous_laser = held tentacles.
 */
export function handleLocalCombatFire(context: LocalCombatFireContext): void {
  const {
    Phaser,
    player,
    lastFiringAt,
    lastContinuousLaserHitAt,
    aimRotation,
    mobileState,
    spaceKey,
    audioManager,
    isChatInputFocused,
    isInvulnerable,
    isInsideSafeZone,
    lastWorldSafeZone,
  } = context;

  const now = Date.now();
  const activeSkill = gameStore.getState().activeSkillEffect;

  if (activeSkill && now >= activeSkill.expiresAt) {
    gameStore.getState().setActiveSkillEffect(null);
  }

  const choice = gameStore.getState().user?.shipChoice;
  const appearanceTint = gameStore.getState().keeperAppearance?.tint;
  const tint =
    typeof appearanceTint === "number" && appearanceTint !== 0xffffff
      ? appearanceTint
      : choice === "keeper20"
        ? 0xffa500
        : 0xc8e8ff;
  const beamAngle = aimRotation - Math.PI / 2;

  // Attach from the rear of the body (tail root), not the eye muzzle.
  const rearOffset = new Phaser.Math.Vector2(0, 22);
  rearOffset.rotate(aimRotation);
  const originX = player.x + rearOffset.x;
  const originY = player.y + rearOffset.y;

  const published: Arena3dWhipSegment[] = [];
  let lean = 0;

  // --- Continuous skill (held multi-tentacles) ---
  const isContinuousLaser =
    activeSkill?.skillId === "continuous_laser" &&
    now < (activeSkill?.expiresAt ?? 0);
  const beamLevel = isContinuousLaser
    ? Math.max(
        1,
        gameStore.getState().player?.mutations?.skillLevels?.continuous_laser ??
          1
      )
    : 0;
  const beamParams = beamLevel >= 1 ? getContinuousBeamParams(beamLevel) : null;

  if (!isContinuousLaser || !beamParams) {
    clearPhaserBeamGraphics(context);
    if (context.continuousLaserSfxOn) {
      audioManager.stopContinuousLaserSound();
      context.setContinuousLaserSfxOn(false);
    }
  } else {
    const { beamCount, damageMultiplier } = beamParams;
    const spreads = continuousSpreads(beamCount);
    clearPhaserBeamGraphics(context);

    if (!context.continuousLaserSfxOn) {
      if (typeof window !== "undefined") {
        const vol = gameStore.getState().sfxVolume ?? 0.55;
        audioManager.startContinuousLaserSound(Math.max(0, Math.min(1, vol)));
      }
      player.play(getShipAttackAnim(choice), true);
      context.setContinuousLaserSfxOn(true);
    }
    lean = Math.max(lean, 0.85);

    const wrapTargets = collectWrapTargets(
      context,
      originX,
      originY,
      beamAngle,
      WHIP_LENGTH,
      spreads.length
    );
    for (let i = 0; i < spreads.length; i++) {
      const half = (spreads.length - 1) / 2;
      const rootOff = spreads.length <= 1 ? 0 : (i - half) * 5;
      const target =
        wrapTargets.length > 0
          ? wrapTargets[i % wrapTargets.length]
          : null;
      published.push({
        points: buildWhipPoints(
          originX,
          originY,
          beamAngle + spreads[i],
          WHIP_LENGTH,
          i,
          1,
          now,
          rootOff,
          target
        ),
        color: tint,
        opacity: 0.92,
        width: 3.2,
      });
    }

    if (now - lastContinuousLaserHitAt >= CONTINUOUS_LASER_HIT_INTERVAL_MS) {
      context.setLastContinuousLaserHitAt(now);
      const baseDamage = gameStore.getState().player?.damage ?? 18;
      const damage = Math.floor(baseDamage * damageMultiplier);
      hitScanWhips(
        context,
        originX,
        originY,
        beamAngle,
        spreads,
        WHIP_LENGTH,
        damage,
        true
      );
    }
  }

  // --- Whip attack: HOLD space for continuous tentacles ---
  // CHANGED: Now uses hold instead of tap for main attack
  const isHoldingFire =
    mobileState.enabled
      ? mobileState.fireHeld
      : spaceKey && spaceKey.isDown;

  // Energy cost for basic whip attack (per 150ms tick)
  // Reduced from 1 to 0.33 (≈2.2 energy/sec instead of 6.7)
  const WHIP_ENERGY_COST = 0.33;

  if (isHoldingFire && !isContinuousLaser) {
    // Check invulnerability before attacking
    if (isInvulnerable()) {
      return; // Can't attack while invulnerable
    }
    
    // Check energy before attacking
    const currentEnergy = gameStore.getState().player?.resources?.scrap ?? 0;
    if (currentEnergy < WHIP_ENERGY_COST) {
      // Not enough energy — show error and skip attack
      gameStore.setState({ error: "Недостаточно энергии для атаки щупальцами." });
      return;
    }

    // Continuous whip attack while holding
    const wrapTargets = collectWrapTargets(
      context,
      originX,
      originY,
      beamAngle,
      WHIP_LENGTH,
      TAP_WHIP_COUNT
    );
    
    lean = Math.max(lean, 0.75);
    
    for (let i = 0; i < TAP_WHIP_COUNT; i++) {
      const half = (TAP_WHIP_COUNT - 1) / 2;
      const rootOff = TAP_WHIP_COUNT <= 1 ? 0 : (i - half) * 5;
      const target =
        wrapTargets.length > 0
          ? wrapTargets[i % wrapTargets.length]
          : null;
      
      published.push({
        points: buildWhipPoints(
          originX,
          originY,
          beamAngle + tapSpreads(TAP_WHIP_COUNT)[i],
          WHIP_LENGTH,
          i,
          1,
          now,
          rootOff,
          target
        ),
        color: tint,
        opacity: 0.95,
        width: 4.5, // THICKER for better visibility
      });
    }
    
    // Hit scan every 150ms while holding
    if (now - lastContinuousLaserHitAt >= 150) {
      context.setLastContinuousLaserHitAt(now);
      const baseDamage = gameStore.getState().player?.damage ?? 18;
      const damage = Math.floor(baseDamage * 0.6); // 60% damage for held attack
      hitScanWhips(
        context,
        originX,
        originY,
        beamAngle,
        tapSpreads(TAP_WHIP_COUNT),
        WHIP_LENGTH,
        damage,
        false
      );
      // Consume energy for the attack
      gameStore.getState().consumeEnergy(WHIP_ENERGY_COST);
    }
    
    // Play attack animation + lightning crack sound
    if (!context.continuousLaserSfxOn) {
      player.play(getShipAttackAnim(choice), true);
      audioManager.playLightningCrackSound();
      context.setContinuousLaserSfxOn(true);
    }
  } else if (!isHoldingFire && context.continuousLaserSfxOn) {
    // Stop sound when released
    clearPhaserBeamGraphics(context);
    if (context.continuousLaserSfxOn) {
      audioManager.stopContinuousLaserSound();
      context.setContinuousLaserSfxOn(false);
    }
  }

  // --- Tap whip strike (REMOVED - now using hold) ---
  // Keeping this block commented out for reference
  /*
  const fireFromMobile =
    mobileState.enabled &&
    (mobileState.fireJustPressed ||
      (mobileState.fireHeld && now - lastFiringAt > mobileState.fireRepeatMs));

  const fireFromKeyboard =
    spaceKey && Phaser.Input.Keyboard.JustDown(spaceKey);

  if (fireFromMobile || fireFromKeyboard) {
    mobileState.fireJustPressed = false;

    if (isChatInputFocused()) {
      // ignore
    } else if (isInvulnerable()) {
      // ignore
    } else {
      const zoneNow = lastWorldSafeZone;
      const zoneActiveNow = zoneNow && (zoneNow.expiresAt ?? 0) > Date.now();
      const inSafeZoneNow =
        zoneActiveNow && isInsideSafeZone(zoneNow, player.x, player.y);
      if (inSafeZoneNow || gameStore.getState().playerInSafeZone) {
        // ignore
      } else {
        const active = context.whipStrike;
        const canStart =
          !active ||
          active.hitDone ||
          now - active.startedAt >= EXTEND_MS;

        if (canStart && !isContinuousLaser) {
          const spreads = tapSpreads(TAP_WHIP_COUNT);
          context.setWhipStrike({
            startedAt: now,
            aimRotation,
            originX,
            originY,
            tint,
            hitDone: false,
            spreads,
          });
          context.setLastFiringAt(now);

          const attackKey = getShipAttackAnim(choice);
          const idleKey = getShipIdleAnim(choice);
          player.play(attackKey, true);
          player.once(`animationcomplete-${attackKey}`, () => {
            if (!player || !player.active) return;
            const currentChoice = gameStore.getState().user?.shipChoice;
            const health = player.getData("health") as number | undefined;
            if (
              (health ?? 0) > 0 &&
              getShipIdleAnim(currentChoice) === idleKey
            ) {
              player.play(idleKey, true);
            }
          });

          audioManager.playLaserSound();
        }
      }
    }
  }
  */

  // Animate / resolve active tap strike (DISABLED - using hold attack now)
  const strike = context.whipStrike;
  if (strike) {
    const elapsed = now - strike.startedAt;
    const total = EXTEND_MS + RETRACT_MS;
    if (elapsed >= total) {
      context.setWhipStrike(null);
    } else {
      let extendT: number;
      if (elapsed <= EXTEND_MS) {
        extendT = easeOutCubic(elapsed / EXTEND_MS);
      } else {
        extendT = 1 - easeInCubic((elapsed - EXTEND_MS) / RETRACT_MS);
      }

      lean = Math.max(lean, extendT);

      // Follow player slightly while extending so the base stays attached.
      const liveOriginX = originX;
      const liveOriginY = originY;
      const liveAngle = strike.aimRotation - Math.PI / 2;

      if (!isContinuousLaser) {
        const wrapTargets = collectWrapTargets(
          context,
          liveOriginX,
          liveOriginY,
          liveAngle,
          WHIP_LENGTH * Math.max(0.2, extendT),
          strike.spreads.length
        );
        for (let i = 0; i < strike.spreads.length; i++) {
          const half = (strike.spreads.length - 1) / 2;
          const rootOff =
            strike.spreads.length <= 1 ? 0 : (i - half) * 4.5;
          const target =
            wrapTargets.length > 0
              ? wrapTargets[i % wrapTargets.length]
              : null;
          published.push({
            points: buildWhipPoints(
              liveOriginX,
              liveOriginY,
              liveAngle + strike.spreads[i],
              WHIP_LENGTH,
              i + 10,
              extendT,
              now,
              rootOff,
              target
            ),
            color: strike.tint,
            opacity: 0.72 + extendT * 0.22,
            width: 2.8 + extendT * 0.6,
          });
        }
      }

      if (!strike.hitDone && elapsed >= EXTEND_MS * 0.85) {
        strike.hitDone = true;
        context.setWhipStrike({ ...strike, hitDone: true });
        const damage = gameStore.getState().player?.damage ?? 18;
        hitScanWhips(
          context,
          liveOriginX,
          liveOriginY,
          liveAngle,
          strike.spreads,
          WHIP_LENGTH,
          damage,
          false
        );
      }
    }
  }

  setAttackLean(player, isContinuousLaser ? Math.max(lean, 0.75) : lean);
  publishWhips(context, published);
}
