import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import {
  ENEMY_TEXTURE_KEYS,
  ENEMY_TEXTURES_BY_GRADE,
} from "../../../server/game/shared/enemyRoster";
import {
  ASTEROID_SHAPE_PRESETS,
  createAsteroidMesh,
} from "./createAsteroidGeometry";
import {
  createEnemyMesh,
  enemyShapeForTextureKey,
  enemyStyleForTextureKey,
} from "./createEnemyMesh";

/**
 * Asteroid visuals:
 * - tevy.dev two-lobed asteroid (CC0) — real irregular rock GLB
 * - procedural lumpy/cratered meshes — potato rocks (not Kenney track “barrels”)
 */
export const ASTEROID_GLB = {
  twoLobed: "/assets/asteroids/glb/two_lobed.glb",
  twoLobedLod1: "/assets/asteroids/glb/two_lobed_lod1.glb",
} as const;

/** Cosmic cell GLB model (generated via Blender script). */
export const COSMIC_CELL_GLB = "/assets/keepers/cosmic_cell.glb";

/** Lightning/electric tentacle GLB model. */
export const KEEPER_LIGHTNING_GLB = "/assets/keepers/lightning.glb";

/** Speed/haste effect GLB model. */
export const KEEPER_SPEED_EFFECT_GLB = "/assets/keepers/speed_effect.glb";

/** @deprecated Fantasy mob GLBs retired — enemies are procedural space meshes. */
export const MOB_GLB = {} as const;

/** Synthetic procedural enemy templates (legacy indexed + per-texture). */
export const ENEMY_PROCEDURAL = [
  "procedural:enemy-0",
  "procedural:enemy-1",
  "procedural:enemy-2",
  "procedural:enemy-3",
  "procedural:enemy-4",
  "procedural:enemy-5",
  "procedural:enemy-6",
  "procedural:enemy-7",
] as const;

function proceduralEnemyKey(textureKey: string): string {
  return `procedural:enemy:${textureKey}`;
}

/** Synthetic keys for in-memory procedural templates. */
export const ASTEROID_PROCEDURAL = ASTEROID_SHAPE_PRESETS.map(
  (_, i) => `procedural:asteroid-${i}`
);

export type AsteroidModelKey = keyof typeof ASTEROID_GLB;

const templates = new Map<string, THREE.Object3D>();
const pending = new Map<string, Promise<THREE.Object3D | null>>();
const loader = new GLTFLoader();

function ensureEnemyProceduralTemplate(url: string): THREE.Object3D | null {
  if (!url.startsWith("procedural:enemy")) return null;
  const hit = templates.get(url);
  if (hit) return hit;

  let textureKey = url;
  if (url.startsWith("procedural:enemy:")) {
    textureKey = url.slice("procedural:enemy:".length);
  } else {
    // procedural:enemy-N
    const m = /^procedural:enemy-(\d+)$/.exec(url);
    textureKey = m ? `enemy_${m[1]}` : url;
  }

  const { style, seed } = enemyStyleForTextureKey(textureKey);
  const shape = enemyShapeForTextureKey(textureKey);
  const root = createEnemyMesh(style, shape, seed);
  templates.set(url, root);
  return root;
}

/** Lay the longest axis into XZ so top-down view shows a rocky silhouette, not a barrel lid. */
function layFlatOnPlayPlane(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y >= size.x && size.y >= size.z) {
    root.rotation.z = Math.PI / 2;
  } else if (size.z >= size.x && size.z >= size.y) {
    root.rotation.x = Math.PI / 2;
  }
  root.updateMatrixWorld(true);
}

function normalizeUnitCentered(root: THREE.Object3D, yScale = 1): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  root.scale.setScalar(1 / maxDim);
  if (yScale !== 1) root.scale.y *= yScale;
  root.updateMatrixWorld(true);
  const center = new THREE.Vector3();
  new THREE.Box3().setFromObject(root).getCenter(center);
  root.position.sub(center);
  // Sit feet near y=0 for upright creatures
  root.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(root);
  root.position.y -= box2.min.y;
}

/** Swap PBR mats to Lambert — cheaper with many clones on screen. */
function toLambert(
  src: THREE.Material,
  tint?: THREE.Color
): THREE.MeshLambertMaterial {
  const std = src as THREE.MeshStandardMaterial;
  const color = tint
    ? tint.clone()
    : std.color
      ? std.color.clone()
      : new THREE.Color(0xffffff);
  const mat = new THREE.MeshLambertMaterial({
    color,
    map: "map" in std ? std.map ?? null : null,
    transparent: !!std.transparent,
    opacity: typeof std.opacity === "number" ? std.opacity : 1,
    side: std.side ?? THREE.FrontSide,
    flatShading: true,
  });
  src.dispose();
  return mat;
}

function prepareAsteroidGltf(root: THREE.Object3D): THREE.Object3D {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((m) => {
      const tint = new THREE.Color(0x6a5a4c);
      tint.offsetHSL(0, 0.02, -0.05);
      return toLambert(m, tint);
    });
    mesh.material = next.length === 1 ? next[0]! : next;
  });
  layFlatOnPlayPlane(root);
  normalizeUnitCentered(root, 0.72);
  return root;
}

/**
 * Replace SkinnedMesh with static Mesh in bind pose.
 * Top-down arena only bobs the root — bones are wasted CPU every frame.
 */
function bakeSkinnedToStatic(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const skinned: THREE.SkinnedMesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      skinned.push(obj as THREE.SkinnedMesh);
    }
  });
  for (const sm of skinned) {
    const parent = sm.parent;
    if (!parent) continue;
    sm.skeleton?.pose();
    const mesh = new THREE.Mesh(sm.geometry, sm.material);
    mesh.name = sm.name;
    mesh.frustumCulled = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.position.copy(sm.position);
    mesh.quaternion.copy(sm.quaternion);
    mesh.scale.copy(sm.scale);
    mesh.renderOrder = sm.renderOrder;
    parent.add(mesh);
    parent.remove(sm);
  }
}

/** Keep Quaternius palette; upright on play plane for top-down tilt. */
function prepareMonsterGltf(root: THREE.Object3D): THREE.Object3D {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((m) => toLambert(m));
    mesh.material = next.length === 1 ? next[0]! : next;
  });
  bakeSkinnedToStatic(root);
  normalizeUnitCentered(root, 1);
  root.userData.staticBaked = true;
  return root;
}

function ensureProceduralTemplates(): void {
  ASTEROID_PROCEDURAL.forEach((key, i) => {
    if (templates.has(key)) return;
    const root = createAsteroidMesh(i);
    // Already ~unit sized from createAsteroidGeometry
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    root.scale.setScalar(1 / maxDim);
    root.updateMatrixWorld(true);
    const center = new THREE.Vector3();
    new THREE.Box3().setFromObject(root).getCenter(center);
    root.position.sub(center);
    templates.set(key, root);
  });

  ENEMY_PROCEDURAL.forEach((key) => {
    ensureEnemyProceduralTemplate(key);
  });
  for (const key of ENEMY_TEXTURE_KEYS) {
    ensureEnemyProceduralTemplate(proceduralEnemyKey(key));
  }
}

export function preloadAsteroidModels(): void {
  ensureProceduralTemplates();
  for (const url of Object.values(ASTEROID_GLB)) {
    void loadModelTemplate(url);
  }
}

export function preloadMonsterModels(): void {
  ensureProceduralTemplates();
  // Grade-1 space meshes warm the cache; others exist too (cheap procedural).
  for (const k of ENEMY_TEXTURES_BY_GRADE[1]) {
    ensureEnemyProceduralTemplate(proceduralEnemyKey(k));
  }
}

export function loadModelTemplate(url: string): Promise<THREE.Object3D | null> {
  if (url.startsWith("procedural:enemy")) {
    return Promise.resolve(ensureEnemyProceduralTemplate(url));
  }
  if (url.startsWith("procedural:")) {
    ensureProceduralTemplates();
    return Promise.resolve(templates.get(url) ?? null);
  }

  const hit = templates.get(url);
  if (hit) return Promise.resolve(hit);
  const inflight = pending.get(url);
  if (inflight) return inflight;

  // Only asteroids (and legacy paths) still load GLB — enemies are procedural.
  const promise = new Promise<THREE.Object3D | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = prepareAsteroidGltf(gltf.scene);
        templates.set(url, root);
        pending.delete(url);
        resolve(root);
      },
      undefined,
      () => {
        pending.delete(url);
        resolve(null);
      }
    );
  });
  pending.set(url, promise);
  return promise;
}

/**
 * Cyst GLB must stay translucent so the core/eye read through the shell.
 * Do NOT convert the shell to opaque Lambert (asteroid path) — that hides the inside.
 */
function prepareCystGltf(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const name = mesh.name || "";
    const prev = mesh.material;
    const disposePrev = () => {
      const list = Array.isArray(prev) ? prev : [prev];
      for (const m of list) m?.dispose();
    };

    if (name.includes("Shell")) {
      mesh.userData.cystPart = "shell";
      mesh.material = new THREE.MeshPhysicalMaterial({
        color: 0xc8e8ff,
        transparent: true,
        opacity: 0.42,
        roughness: 0.28,
        metalness: 0.08,
        transmission: 0.55,
        thickness: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    } else if (name.includes("Core")) {
      mesh.userData.cystPart = "core";
      mesh.material = new THREE.MeshStandardMaterial({
        color: 0x8ef0ff,
        emissive: 0x66d0ff,
        emissiveIntensity: 1.35,
        roughness: 0.12,
        metalness: 0.28,
        flatShading: true,
      });
    } else if (name.includes("Pupil")) {
      mesh.userData.cystPart = "pupil";
      mesh.material = new THREE.MeshLambertMaterial({
        color: 0x0a0c10,
        flatShading: true,
      });
    } else if (name.includes("Eye")) {
      mesh.userData.cystPart = "eye";
      mesh.material = new THREE.MeshStandardMaterial({
        color: 0x8ce0ff,
        emissive: 0x5ac8ff,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.05,
      });
    } else if (name.includes("Bud")) {
      mesh.userData.cystPart = "bud";
      mesh.material = new THREE.MeshPhysicalMaterial({
        color: 0xb4daf8,
        transparent: true,
        opacity: 0.62,
        roughness: 0.35,
        metalness: 0.1,
        transmission: 0.25,
        thickness: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    } else {
      mesh.userData.cystPart = "other";
      mesh.material = toLambert(
        Array.isArray(prev) ? prev[0]! : prev
      );
      return;
    }

    disposePrev();
  });
}

/**
 * Load the speed/haste effect GLB model.
 * Returns a cloned template ready for instantiation.
 */
export function loadKeeperSpeedEffectTemplate(): Promise<THREE.Object3D | null> {
  const url = KEEPER_SPEED_EFFECT_GLB;
  
  const hit = templates.get(url);
  if (hit) return Promise.resolve(hit);
  
  const inflight = pending.get(url);
  if (inflight) return inflight;
  
  const promise = new Promise<THREE.Object3D | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        
        // Normalize: center and scale to unit size
        normalizeUnitCentered(root);
        
        // Convert materials to Lambert for performance
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => toLambert(m));
            } else {
              mesh.material = toLambert(mesh.material);
            }
          }
        });
        
        templates.set(url, root);
        pending.delete(url);
        resolve(root);
      },
      undefined,
      (err) => {
        console.error("Failed to load speed effect GLB:", err);
        pending.delete(url);
        resolve(null);
      }
    );
  });
  
  pending.set(url, promise);
  return promise;
}

/**
 * Load the lightning/electric tentacle GLB model.
 * Returns a cloned template ready for instantiation.
 */
export function loadKeeperLightningTemplate(): Promise<THREE.Object3D | null> {
  const url = KEEPER_LIGHTNING_GLB;
  
  const hit = templates.get(url);
  if (hit) return Promise.resolve(hit);
  
  const inflight = pending.get(url);
  if (inflight) return inflight;
  
  const promise = new Promise<THREE.Object3D | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        
        // Normalize: center and scale to unit size
        normalizeUnitCentered(root);
        
        // Convert materials to Lambert for performance
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => toLambert(m));
            } else {
              mesh.material = toLambert(mesh.material);
            }
          }
        });
        
        templates.set(url, root);
        pending.delete(url);
        resolve(root);
      },
      undefined,
      (err) => {
        console.error("Failed to load lightning GLB:", err);
        pending.delete(url);
        resolve(null);
      }
    );
  });
  
  pending.set(url, promise);
  return promise;
}

/**
 * Load the cosmic cell GLB model.
 * Returns a cloned template ready for instantiation.
 */
export type CosmicCellTemplate = {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
};

export function loadCosmicCellTemplate(): Promise<CosmicCellTemplate | null> {
  const url = COSMIC_CELL_GLB;
  
  const hit = templates.get(url);
  if (hit) return Promise.resolve(hit as CosmicCellTemplate);
  
  const inflight = pending.get(url);
  if (inflight) return inflight as Promise<CosmicCellTemplate | null>;
  
  const promise = new Promise<CosmicCellTemplate | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        
        // Normalize: center and scale to unit size
        normalizeUnitCentered(root);
        prepareCystGltf(root);
        
        const template: CosmicCellTemplate = {
          scene: root,
          animations: gltf.animations || [],
        };
        
        templates.set(url, template);
        pending.delete(url);
        resolve(template);
      },
      undefined,
      (err) => {
        console.error("Failed to load cosmic cell GLB:", err);
        pending.delete(url);
        resolve(null);
      }
    );
  });
  
  pending.set(url, promise);
  return promise;
}

function hasSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) found = true;
  });
  return found;
}

export function cloneModel(url: string, opts?: { tumble?: boolean }): THREE.Object3D | null {
  if (url.startsWith("procedural:enemy")) {
    ensureEnemyProceduralTemplate(url);
  } else if (url.startsWith("procedural:")) {
    ensureProceduralTemplates();
  }
  const tpl = templates.get(url);
  if (!tpl) return null;
  const needsSkin =
    !tpl.userData.staticBaked && hasSkinnedMesh(tpl);
  const clone = needsSkin ? cloneSkinned(tpl) : tpl.clone(true);
  if (url.startsWith("procedural:enemy")) {
    clone.rotation.y = Math.random() * Math.PI * 2;
  } else if (opts?.tumble !== false && !url.startsWith("procedural:enemy")) {
    // Per-instance spin so rocks don't look identical from above
    clone.rotation.y = Math.random() * Math.PI * 2;
    clone.rotation.x += (Math.random() - 0.5) * 0.35;
    clone.rotation.z += (Math.random() - 0.5) * 0.35;
  }
  return clone;
}

/** Pick asteroid visual from Phaser texture key. */
export function asteroidUrlForTextureKey(textureKey: string): string {
  const k = textureKey.toLowerCase();
  let hash = 0;
  for (let i = 0; i < textureKey.length; i++) {
    hash = (hash * 31 + textureKey.charCodeAt(i)) | 0;
  }
  const h = Math.abs(hash);

  // Mostly procedural cratered spheres — tevy two-lobed reads as a “log” from top-down.
  if (k.includes("big") && h % 7 === 0) {
    return ASTEROID_GLB.twoLobedLod1;
  }
  return ASTEROID_PROCEDURAL[h % ASTEROID_PROCEDURAL.length];
}

/** Map Phaser enemy texture keys → procedural space meshes (no fantasy bipeds). */
export function monsterUrlForTextureKey(textureKey: string): string {
  if (textureKey.toLowerCase().includes("keeper")) {
    return proceduralEnemyKey("enemy_goleling");
  }
  if ((ENEMY_TEXTURE_KEYS as readonly string[]).includes(textureKey)) {
    return proceduralEnemyKey(textureKey);
  }
  return proceduralEnemyUrlForTextureKey(textureKey);
}

export function proceduralEnemyUrlForTextureKey(textureKey: string): string {
  return proceduralEnemyKey(textureKey || "enemy_blue_1");
}

export function disposeModelCache(): void {
  for (const tpl of templates.values()) {
    tpl.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m?.dispose();
    });
  }
  templates.clear();
  pending.clear();
}
