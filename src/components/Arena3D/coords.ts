/**
 * Phaser world is 2D XY (y down).
 * Three arena uses XZ as the play plane (y up): phaser (x,y) → three (x, 0, y).
 */

export type PhaserVec2 = { x: number; y: number };

export type ThreeVec3 = { x: number; y: number; z: number };

/** Phaser sprite rotation (radians, Phaser convention) → yaw around Three Y. */
export function phaserRotationToYaw(rotation: number): number {
  return -rotation;
}

export function phaserToThree(
  x: number,
  y: number,
  height = 0
): ThreeVec3 {
  return { x, y: height, z: y };
}

export function threeToPhaser(x: number, z: number): PhaserVec2 {
  return { x, y: z };
}

export function setObjectPhaserPos(
  obj: { position: { set: (x: number, y: number, z: number) => void } },
  phaserX: number,
  phaserY: number,
  height = 0
): void {
  obj.position.set(phaserX, height, phaserY);
}
