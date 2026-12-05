import * as THREE from "three";

export type BlackHoleStyle = {
  /** Accretion / glow hue */
  diskColor: number;
  emissive: number;
  /** Outer photon-ring tint */
  photonColor: number;
};

export const BLACK_HOLE_STYLES = {
  warp: {
    diskColor: 0x9b5cff,
    emissive: 0x6b21a8,
    photonColor: 0xe9d5ff,
  },
  same: {
    diskColor: 0x5eead4,
    emissive: 0x0f766e,
    photonColor: 0xccfbf1,
  },
  default: {
    diskColor: 0x818cf8,
    emissive: 0x4338ca,
    photonColor: 0xc7d2fe,
  },
} as const satisfies Record<string, BlackHoleStyle>;

/**
 * Game-ready black hole: event horizon + layered accretion disk + photon ring.
 * Unit-sized (~diameter 1), centered, disk in XZ (top-down readable).
 */
export function createBlackHoleMesh(
  style: BlackHoleStyle = BLACK_HOLE_STYLES.default
): THREE.Group {
  const root = new THREE.Group();
  root.userData.blackHoleAnim = {
    disks: [] as THREE.Object3D[],
    photon: null as THREE.Object3D | null,
    haze: null as THREE.Object3D | null,
  };

  // --- Event horizon (near-black core) ---
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0x020008,
    })
  );
  root.add(horizon);

  // Inner glow shell (subtle violet rim)
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    new THREE.MeshBasicMaterial({
      color: style.emissive,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  root.add(rim);

  // --- Accretion disk (flat, multi-layer) — unlit for fill-rate cost ---
  const diskGeo = new THREE.RingGeometry(0.38, 0.95, 32, 1);
  const diskMat = new THREE.MeshBasicMaterial({
    color: style.diskColor,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const disk = new THREE.Mesh(diskGeo, diskMat);
  disk.rotation.x = -Math.PI / 2;
  disk.position.y = 0.02;
  root.add(disk);
  root.userData.blackHoleAnim.disks.push(disk);

  const disk2 = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.78, 24, 1),
    new THREE.MeshBasicMaterial({
      color: style.photonColor,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  disk2.rotation.x = -Math.PI / 2;
  disk2.position.y = 0.04;
  root.add(disk2);
  root.userData.blackHoleAnim.disks.push(disk2);

  // One swirl ribbon (was 3)
  const ribbon = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.025, 6, 24),
    new THREE.MeshBasicMaterial({
      color: style.diskColor,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ribbon.rotation.x = Math.PI / 2 + 0.12;
  ribbon.position.y = 0.03;
  root.add(ribbon);
  root.userData.blackHoleAnim.disks.push(ribbon);

  // --- Photon ring ---
  const photon = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.035, 6, 32),
    new THREE.MeshBasicMaterial({
      color: style.photonColor,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  photon.rotation.x = Math.PI / 2.4;
  photon.position.y = 0.08;
  root.add(photon);
  root.userData.blackHoleAnim.photon = photon;

  // Outer haze / gravitational glow
  const haze = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 12, 10),
    new THREE.MeshBasicMaterial({
      color: style.emissive,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  root.add(haze);
  root.userData.blackHoleAnim.haze = haze;

  // Polar jets (subtle)
  const jetMat = new THREE.MeshBasicMaterial({
    color: style.photonColor,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const jetGeo = new THREE.ConeGeometry(0.08, 0.7, 8, 1, true);
  const jetUp = new THREE.Mesh(jetGeo, jetMat);
  jetUp.position.y = 0.55;
  const jetDown = new THREE.Mesh(jetGeo, jetMat.clone());
  jetDown.rotation.x = Math.PI;
  jetDown.position.y = -0.55;
  root.add(jetUp, jetDown);

  return root;
}

export function styleForBlackHoleTextureKey(
  textureKey: string | undefined,
  tint?: number
): BlackHoleStyle {
  const k = (textureKey ?? "").toLowerCase();
  let base: BlackHoleStyle;
  if (k.includes("2") || k.includes("warp")) base = { ...BLACK_HOLE_STYLES.warp };
  else if (k.includes("3") || k.includes("same")) base = { ...BLACK_HOLE_STYLES.same };
  else base = { ...BLACK_HOLE_STYLES.default };

  // Sector destination color tints the accretion disk; keep photon ring for contrast.
  if (tint != null && tint !== 0xffffff && tint !== 0) {
    return {
      ...base,
      diskColor: tint,
      emissive: tint,
    };
  }
  return base;
}

/** Advance accretion-disk animation; call each frame. */
export function tickBlackHoleMesh(root: THREE.Object3D, spin: number): void {
  const anim = root.userData.blackHoleAnim as
    | {
        disks: THREE.Object3D[];
        photon: THREE.Object3D | null;
        haze: THREE.Object3D | null;
      }
    | undefined;
  if (!anim) return;
  anim.disks.forEach((d, i) => {
    d.rotation.z = spin * (1.2 + i * 0.35) * (i % 2 === 0 ? 1 : -1);
  });
  if (anim.photon) {
    anim.photon.rotation.z = spin * 0.8;
    const pulse = 0.92 + Math.sin(spin * 3) * 0.08;
    anim.photon.scale.setScalar(pulse);
  }
  if (anim.haze) {
    anim.haze.rotation.y = spin * 0.25;
    const mat = (anim.haze as THREE.Mesh).material as THREE.MeshBasicMaterial;
    if (mat) mat.opacity = 0.1 + Math.sin(spin * 2) * 0.04;
  }
}
