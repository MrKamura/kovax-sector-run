/**
 * Arena 3D is the only arena view. Phaser stays as an invisible sim/input backend.
 */
export function isArena3DEnabled(): boolean {
  return true;
}

export function setArena3DEnabled(_enabled: boolean): void {
  // 2D arena view was removed; the flag cannot turn Three off.
}

export const ARENA_3D_STORAGE_KEY = "kovax_arena_3d";
