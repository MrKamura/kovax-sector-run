import * as THREE from "three";

/** Deterministic 3D hash noise in [-1, 1]. */
function hash3(x: number, y: number, z: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}

function fbm(
  x: number,
  y: number,
  z: number,
  seed: number,
  octaves = 4
): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * hash3(x * freq, y * freq, z * freq, seed + i * 17);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / Math.max(1e-6, norm);
}

export type AsteroidShapeOpts = {
  seed: number;
  /** Overall lumpiness. */
  lump?: number;
  /** Number of crater punches. */
  craters?: number;
  /** Stretch axes for potato / elongated rocks. */
  stretch?: [number, number, number];
  detail?: number;
};

/**
 * Irregular cratered asteroid mesh (unit-ish size, centered).
 * Looks like rock from any angle — not Kenney “track barrel” meteors.
 */
export function createAsteroidGeometry(opts: AsteroidShapeOpts): THREE.BufferGeometry {
  const seed = opts.seed;
  const lump = opts.lump ?? 0.38;
  const craterCount = opts.craters ?? 5;
  const stretch = opts.stretch ?? [1, 0.88, 1.05];
  const detail = opts.detail ?? 3;

  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  // Precompute crater centers on the sphere
  const craters: Array<{ dir: THREE.Vector3; radius: number; depth: number }> =
    [];
  for (let i = 0; i < craterCount; i++) {
    const a = hash3(i + 1, seed, 2, seed) * Math.PI;
    const b = hash3(i + 3, seed, 4, seed) * Math.PI * 2;
    const dir = new THREE.Vector3(
      Math.sin(a) * Math.cos(b),
      Math.cos(a),
      Math.sin(a) * Math.sin(b)
    ).normalize();
    craters.push({
      dir,
      radius: 0.18 + Math.abs(hash3(i, 9, seed, 1)) * 0.28,
      depth: 0.12 + Math.abs(hash3(i, 5, seed, 2)) * 0.22,
    });
  }

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.copy(v).normalize();

    let r = 1 + lump * fbm(n.x * 1.6, n.y * 1.6, n.z * 1.6, seed);
    r += 0.12 * fbm(n.x * 4.2, n.y * 4.2, n.z * 4.2, seed + 50);

    for (const c of craters) {
      const d = n.distanceTo(c.dir);
      if (d < c.radius) {
        const t = 1 - d / c.radius;
        // Smooth crater bowl
        const bowl = t * t * (3 - 2 * t);
        r -= c.depth * bowl;
        // Slight rim
        r += c.depth * 0.18 * Math.sin(t * Math.PI);
      }
    }

    r = Math.max(0.35, r);
    v.copy(n).multiplyScalar(r);
    v.x *= stretch[0];
    v.y *= stretch[1];
    v.z *= stretch[2];
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();

  // Normalize to ~unit bounding size
  geo.computeBoundingBox();
  const size = new THREE.Vector3();
  geo.boundingBox!.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  geo.scale(1 / maxDim, 1 / maxDim, 1 / maxDim);
  geo.center();
  geo.computeVertexNormals();

  return geo;
}

export const ASTEROID_SHAPE_PRESETS: AsteroidShapeOpts[] = [
  // Nearly round in XZ (top-down); detail 3 is a good look/FPS trade after count cut.
  { seed: 11, lump: 0.52, craters: 9, stretch: [1.08, 0.7, 1.02], detail: 3 },
  { seed: 27, lump: 0.48, craters: 8, stretch: [1.0, 0.68, 1.1], detail: 3 },
  { seed: 43, lump: 0.55, craters: 10, stretch: [1.12, 0.65, 0.98], detail: 3 },
  { seed: 61, lump: 0.46, craters: 7, stretch: [0.96, 0.72, 1.08], detail: 3 },
  { seed: 89, lump: 0.5, craters: 11, stretch: [1.05, 0.66, 1.05], detail: 3 },
];

const ROCK_COLORS = [0x8b7355, 0x6b6358, 0x9a7b5c, 0x5c564c, 0xa08060];

export function createAsteroidMesh(presetIndex: number): THREE.Object3D {
  const preset =
    ASTEROID_SHAPE_PRESETS[
      ((presetIndex % ASTEROID_SHAPE_PRESETS.length) +
        ASTEROID_SHAPE_PRESETS.length) %
        ASTEROID_SHAPE_PRESETS.length
    ];
  const geo = createAsteroidGeometry(preset);
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos as THREE.BufferAttribute, i).normalize();
    uv[i * 2] = 0.5 + Math.atan2(v.z, v.x) / (Math.PI * 2);
    uv[i * 2 + 1] = 0.5 + Math.asin(Math.max(-1, Math.min(1, v.y))) / Math.PI;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

  const mat = new THREE.MeshLambertMaterial({
    color: ROCK_COLORS[presetIndex % ROCK_COLORS.length],
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const root = new THREE.Group();
  root.add(mesh);
  return root;
}
