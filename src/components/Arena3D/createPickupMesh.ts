import * as THREE from "three";

export type PickupStyle = {
  core: number;
  emissive: number;
  accent: number;
  haze: number;
};

export const PICKUP_STYLES = {
  /** Scrap / «Энергия» — electric bronze bolt */
  energy: {
    core: 0xffe29a,
    emissive: 0xf59e0b,
    accent: 0xffd27a,
    haze: 0xfbbf24,
  },
  /** Tokens — gold star */
  tokens: {
    core: 0xfff4c2,
    emissive: 0xeab308,
    accent: 0xfacc15,
    haze: 0xfde68a,
  },
} as const satisfies Record<string, PickupStyle>;

/**
 * Volumetric pickup: energy crystal/bolt or gold star nugget.
 * Unit-sized (~1), centered, readable from top-down tilt.
 */
export function createPickupMesh(
  style: PickupStyle = PICKUP_STYLES.energy,
  kind: "energy" | "tokens" = "energy"
): THREE.Group {
  const root = new THREE.Group();
  root.userData.pickupAnim = {
    orbit: [] as THREE.Object3D[],
    core: null as THREE.Object3D | null,
    haze: null as THREE.Object3D | null,
  };

  if (kind === "tokens") {
    buildTokenStar(root, style);
  } else {
    buildEnergyBolt(root, style);
  }

  return root;
}

function buildEnergyBolt(root: THREE.Group, style: PickupStyle): void {
  const anim = root.userData.pickupAnim;

  // Faceted energy crystal (tall octahedron)
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: style.core,
      emissive: style.emissive,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.55,
    })
  );
  crystal.scale.set(0.72, 1.35, 0.72);
  root.add(crystal);
  anim.core = crystal;

  // Inner hot core
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xfff7e0,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  root.add(core);

  // Lightning shard accents
  const shardMat = new THREE.MeshBasicMaterial({
    color: style.accent,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.55, 4, 1, true),
      shardMat.clone()
    );
    const a = (i / 4) * Math.PI * 2;
    shard.position.set(Math.cos(a) * 0.22, (i % 2 === 0 ? 0.1 : -0.08), Math.sin(a) * 0.22);
    shard.rotation.z = Math.cos(a) * 0.55;
    shard.rotation.x = Math.sin(a) * 0.55;
    root.add(shard);
    anim.orbit.push(shard);
  }

  // Orbiting spark rings
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.38 + i * 0.12, 0.018, 8, 32),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? style.accent : style.haze,
        transparent: true,
        opacity: 0.65 - i * 0.15,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.rotation.x = Math.PI / 2 + (i === 0 ? 0.35 : -0.45);
    ring.rotation.z = i * 0.7;
    root.add(ring);
    anim.orbit.push(ring);
  }

  // Soft glow haze
  const haze = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 16, 12),
    new THREE.MeshBasicMaterial({
      color: style.haze,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  root.add(haze);
  anim.haze = haze;

  // Ground spark disc (readable top-down)
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.55, 32),
    new THREE.MeshBasicMaterial({
      color: style.emissive,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -0.35;
  root.add(disc);
  anim.orbit.push(disc);
}

function buildTokenStar(root: THREE.Group, style: PickupStyle): void {
  const anim = root.userData.pickupAnim;

  // Extruded-ish star from dual pyramids + torus
  const nugget = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({
      color: style.core,
      emissive: style.emissive,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.8,
    })
  );
  root.add(nugget);
  anim.core = nugget;

  const points = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.48, 0),
    new THREE.MeshStandardMaterial({
      color: style.accent,
      emissive: style.emissive,
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.75,
    })
  );
  points.scale.set(1, 0.45, 1);
  root.add(points);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.04, 8, 40),
    new THREE.MeshBasicMaterial({
      color: style.haze,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.rotation.x = Math.PI / 2.3;
  root.add(halo);
  anim.orbit.push(halo);

  const haze = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 16, 12),
    new THREE.MeshBasicMaterial({
      color: style.haze,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  root.add(haze);
  anim.haze = haze;
}

export function styleForPickupTextureKey(
  textureKey: string | undefined
): { style: PickupStyle; kind: "energy" | "tokens" } {
  const k = (textureKey ?? "").toLowerCase();
  if (k.includes("token") || k.includes("star") || k.includes("gold")) {
    return { style: { ...PICKUP_STYLES.tokens }, kind: "tokens" };
  }
  return { style: { ...PICKUP_STYLES.energy }, kind: "energy" };
}

/** Spin / pulse animation; call each frame. */
export function tickPickupMesh(root: THREE.Object3D, spin: number): void {
  const anim = root.userData.pickupAnim as
    | {
        orbit: THREE.Object3D[];
        core: THREE.Object3D | null;
        haze: THREE.Object3D | null;
      }
    | undefined;
  if (!anim) return;
  if (anim.core) {
    anim.core.rotation.y = spin * 1.4;
    anim.core.rotation.x = Math.sin(spin * 1.1) * 0.15;
  }
  anim.orbit.forEach((o, i) => {
    o.rotation.z = spin * (0.9 + i * 0.25) * (i % 2 === 0 ? 1 : -1);
  });
  if (anim.haze) {
    const mat = (anim.haze as THREE.Mesh).material as THREE.MeshBasicMaterial;
    if (mat) mat.opacity = 0.14 + Math.sin(spin * 2.4) * 0.06;
    anim.haze.scale.setScalar(1 + Math.sin(spin * 2) * 0.06);
  }
}
