import * as THREE from "three";

export type SafeZoneAnim = {
  /** Soft volume sphere */
  volume: THREE.Mesh | null;
  /** Thin outer shell for a readable edge */
  shell: THREE.Mesh | null;
  mats: THREE.Material[];
};

/**
 * Simple spherical safe-zone bubble (unit radius 1).
 * Scale the root by world radius — sphere sits on the floor (center at y=1).
 */
export function createSafeZoneMesh(color = 0x35d06a): THREE.Group {
  const root = new THREE.Group();
  const mats: THREE.Material[] = [];
  const anim: SafeZoneAnim = {
    volume: null,
    shell: null,
    mats,
  };
  root.userData.safeZoneAnim = anim;
  root.userData.safeZoneColor = color;

  const c = new THREE.Color(color);
  const bright = c.clone().lerp(new THREE.Color(0xffffff), 0.25);

  const volumeMat = new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mats.push(volumeMat);
  const volume = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 20),
    volumeMat
  );
  // Bottom of the sphere rests on the play plane after root.scale = radius.
  volume.position.y = 1;
  root.add(volume);
  anim.volume = volume;

  const shellMat = new THREE.MeshBasicMaterial({
    color: bright,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  mats.push(shellMat);
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 28, 20),
    shellMat
  );
  shell.position.y = 1;
  root.add(shell);
  anim.shell = shell;

  return root;
}

export function setSafeZoneMeshColor(root: THREE.Object3D, color: number): void {
  if (root.userData.safeZoneColor === color) return;
  root.userData.safeZoneColor = color;
  const anim = root.userData.safeZoneAnim as SafeZoneAnim | undefined;
  if (!anim) return;
  const c = new THREE.Color(color);
  const bright = c.clone().lerp(new THREE.Color(0xffffff), 0.25);
  if (anim.volume) {
    (anim.volume.material as THREE.MeshBasicMaterial).color.copy(c);
  }
  if (anim.shell) {
    (anim.shell.material as THREE.MeshBasicMaterial).color.copy(bright);
  }
}

/** Soft opacity pulse. */
export function tickSafeZoneMesh(root: THREE.Object3D, spin: number): void {
  const anim = root.userData.safeZoneAnim as SafeZoneAnim | undefined;
  if (!anim) return;
  const pulse = Math.sin(spin * 1.4);
  if (anim.volume) {
    const mat = anim.volume.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.13 + pulse * 0.04;
  }
  if (anim.shell) {
    const mat = anim.shell.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.22 + pulse * 0.06;
  }
}

export function disposeSafeZoneMesh(root: THREE.Object3D): void {
  const anim = root.userData.safeZoneAnim as SafeZoneAnim | undefined;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
  });
  if (anim) {
    for (const m of anim.mats) m.dispose();
    anim.mats.length = 0;
  }
}
