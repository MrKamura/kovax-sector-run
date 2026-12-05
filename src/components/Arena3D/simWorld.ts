import {
  type CircleBody,
  clampToBounds,
  integrate,
  moveWithHeading,
  resolveCircleCircle,
} from "./physics2d";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../PhaserArena/constants";

/**
 * Phaser-free 2D sim world (XY = Phaser coords).
 * Phase 4 scaffold: static obstacles + dynamic actors; WS/combat still driven
 * by the transitional Phaser hybrid until Arcade is fully retired.
 */
export class ArenaSimWorld {
  readonly player: CircleBody = {
    x: WORLD_WIDTH / 2,
    y: WORLD_HEIGHT / 2,
    vx: 0,
    vy: 0,
    radius: 28,
  };
  private staticBodies = new Map<string, CircleBody>();
  private dynamicBodies = new Map<string, CircleBody>();

  setPlayerPose(x: number, y: number, radius?: number): void {
    this.player.x = x;
    this.player.y = y;
    if (radius != null) this.player.radius = radius;
  }

  setPlayerVelocityFromInput(dirX: number, dirY: number, speed: number): void {
    moveWithHeading(this.player, dirX, dirY, speed);
  }

  upsertStatic(id: string, x: number, y: number, radius: number): void {
    const existing = this.staticBodies.get(id);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.radius = radius;
      return;
    }
    this.staticBodies.set(id, {
      x,
      y,
      vx: 0,
      vy: 0,
      radius,
      static: true,
    });
  }

  removeStatic(id: string): void {
    this.staticBodies.delete(id);
  }

  upsertDynamic(id: string, x: number, y: number, radius: number): void {
    const existing = this.dynamicBodies.get(id);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.radius = radius;
      return;
    }
    this.dynamicBodies.set(id, { x, y, vx: 0, vy: 0, radius });
  }

  removeDynamic(id: string): void {
    this.dynamicBodies.delete(id);
  }

  clear(): void {
    this.staticBodies.clear();
    this.dynamicBodies.clear();
  }

  /** Advance sim; resolves player vs statics. */
  step(dtSec: number): void {
    integrate(this.player, dtSec);
    clampToBounds(this.player, WORLD_WIDTH, WORLD_HEIGHT);
    for (const body of this.staticBodies.values()) {
      resolveCircleCircle(this.player, body);
    }
    for (const body of this.dynamicBodies.values()) {
      integrate(body, dtSec);
      clampToBounds(body, WORLD_WIDTH, WORLD_HEIGHT);
      resolveCircleCircle(this.player, body);
    }
  }
}

/** Shared sim instance for the live hybrid (mirrors Phaser poses). */
let sharedSim: ArenaSimWorld | null = null;

export function getSharedArenaSim(): ArenaSimWorld {
  if (!sharedSim) sharedSim = new ArenaSimWorld();
  return sharedSim;
}

export function resetSharedArenaSim(): void {
  sharedSim?.clear();
  sharedSim = null;
}
