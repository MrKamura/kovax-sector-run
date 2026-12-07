import type {
  KeeperAccent,
  KeeperArchetype,
  KeeperSizeTier,
} from "../../../server/game/shared/keeperAppearance";

/** Snapshot of arena entities for the Three.js view (engine-agnostic). */

/** Compact appearance for procedural keeper mesh (Arena3D). */
export type FrameKeeperAppearance = {
  sizeTier: KeeperSizeTier;
  tint: number;
  glow: number;
  archetype: KeeperArchetype;
  accents: KeeperAccent[];
  /** Per-player visual DNA. */
  dnaSeed?: number;
};

export type FrameBillboard = {
  id: string;
  kind:
    | "player"
    | "remote"
    | "enemy"
    | "asteroid"
    | "pickup"
    | "projectile"
    | "blackHole"
    | "addon";
  x: number;
  y: number;
  rotation: number;
  textureKey: string;
  /** Optional spritesheet frame index (0-based). */
  frame?: number;
  frameWidth?: number;
  frameHeight?: number;
  scale: number;
  tint: number;
  opacity: number;
  /** Billboard height above the floor plane. */
  height?: number;
  /** World-space width hint in Phaser pixels (defaults from texture). */
  size?: number;
  /** Keeper visual evolution (player / remote). */
  appearance?: FrameKeeperAppearance;
  /** 0–1 local whip attack lean (body tentacles reach forward). */
  attackLean?: number;
  /** Movement speed (for trail effects). */
  speed?: number;
};

export type FrameRing = {
  id: string;
  kind: "safeZone" | "gravityPit" | "aura";
  x: number;
  y: number;
  radius: number;
  color: number;
  opacity: number;
  height?: number;
};

export type FrameBeam = {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: number;
  opacity: number;
  width: number;
};

/** Active skill cast around the local keeper (Phaser XY). */
export type FrameSkillAura = {
  skillId: string;
  x: number;
  y: number;
};

/** Curved Venom-style tentacle whip (Phaser XY control points). */
export type FrameWhip = {
  id: string;
  points: Array<{ x: number; y: number }>;
  color: number;
  opacity: number;
  width: number;
};

export type FrameLabel = {
  id: string;
  x: number;
  y: number;
  text: string;
  color?: string;
  /** If true, x/y are CSS px from the top-left of the arena view (fixed HUD). */
  screenSpace?: boolean;
};

export type FrameHealthBar = {
  id: string;
  x: number;
  y: number;
  ratio: number;
  low?: boolean;
};

export type FrameEnergyBar = {
  id: string;
  x: number;
  y: number;
  ratio: number;
  low?: boolean;
};

export type ArenaFrameState = {
  seq: number;
  focusX: number;
  focusY: number;
  /** Playable map size in Phaser pixels (sector width/height). */
  mapWidth: number;
  mapHeight: number;
  /** Current sector level (1-5) for themed backgrounds. */
  sectorLevel?: number;
  billboards: FrameBillboard[];
  rings: FrameRing[];
  beams: FrameBeam[];
  whips: FrameWhip[];
  /** Local skill cast. Gravity pits stay in `rings`. */
  skillAura?: FrameSkillAura | null;
  labels: FrameLabel[];
  healthBars: FrameHealthBar[];
  energyBars: FrameEnergyBar[];
};

export function createEmptyFrameState(
  focusX = 0,
  focusY = 0,
  mapWidth = 2200,
  mapHeight = 1600
): ArenaFrameState {
  return {
    seq: 0,
    focusX,
    focusY,
    mapWidth,
    mapHeight,
    billboards: [],
    rings: [],
    beams: [],
    whips: [],
    skillAura: null,
    labels: [],
    healthBars: [],
    energyBars: [],
  };
}
