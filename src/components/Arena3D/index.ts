export { Arena3DView } from "./Arena3DView";
export { BillboardSprite } from "./BillboardSprite";
export { EntityMesh3D, type EntityKind } from "./EntityMesh3D";
export {
  ASTEROID_GLB,
  MOB_GLB,
  preloadAsteroidModels,
  preloadMonsterModels,
  asteroidUrlForTextureKey,
  monsterUrlForTextureKey,
} from "./modelCache";
export {
  attachArena3DView,
  getArena3DView,
  nextFrameSeq,
  publishArenaFrame,
} from "./arenaBridge";
export {
  createEmptyFrameState,
  type ArenaFrameState,
  type FrameBillboard,
  type FrameKeeperAppearance,
  type FrameRing,
  type FrameBeam,
  type FrameWhip,
  type FrameHealthBar,
  type FrameLabel,
} from "./ArenaFrameState";
export { buildArenaFrame, type ArenaFrameSource } from "./buildArenaFrame";
export {
  phaserToThree,
  threeToPhaser,
  phaserRotationToYaw,
  setObjectPhaserPos,
} from "./coords";
export {
  isArena3DEnabled,
  setArena3DEnabled,
  ARENA_3D_STORAGE_KEY,
} from "./isArena3DEnabled";
export * as physics2d from "./physics2d";
export {
  ArenaSimWorld,
  getSharedArenaSim,
  resetSharedArenaSim,
} from "./simWorld";
