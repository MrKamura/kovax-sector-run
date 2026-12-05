import * as THREE from "three";
import type {
  KeeperAccent,
  KeeperArchetype,
} from "../../../server/game/shared/keeperAppearance";

export type KeeperMeshAppearance = {
  sizeTier: 1 | 2 | 3 | 4 | 5;
  tint: number;
  glow: number;
  archetype: KeeperArchetype;
  accents: KeeperAccent[];
  dnaSeed?: number;
};

export type KeeperMeshOpts = {
  appearance: KeeperMeshAppearance;
  /** Hostile / mob palette (darker, no soft player glow bias). */
  hostile?: boolean;
};

export type KeeperAnim = {
  tail: THREE.Object3D[];
  tentacles: THREE.Object3D[];
  glowShell: THREE.Mesh | null;
  mats: THREE.Material[];
  /** Last movement speed (Phaser px / frame) — set by the entity tick. */
  speed: number;
};

const DEFAULT_APP: KeeperMeshAppearance = {
  sizeTier: 1,
  tint: 0xffffff,
  glow: 0.15,
  archetype: "base",
  accents: [],
  dnaSeed: 1,
};

function dna(seed: number, salt: number): number {
  const n = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export function keeperAppearanceKey(a: KeeperMeshAppearance): string {
  return `${a.archetype}|${a.sizeTier}|${a.tint}|${a.glow.toFixed(2)}|${a.dnaSeed ?? 0}|${a.accents.join(",")}`;
}

/**
 * Procedural life-form keeper (unit-ish, head forward +Z, tail −Z).
 * Tier 1 = embryo (head, eye, wagging tail). Higher tiers grow body, tentacles, glow.
 * `dnaSeed` biases proportions so each player looks distinct.
 */
export function createKeeperMesh(opts: KeeperMeshOpts): THREE.Group {
  const app = opts.appearance ?? DEFAULT_APP;
  const hostile = !!opts.hostile;
  const seed = app.dnaSeed ?? 1;
  const tier = app.sizeTier;
  const root = new THREE.Group();
  const mats: THREE.Material[] = [];
  const anim: KeeperAnim = {
    tail: [],
    tentacles: [],
    glowShell: null,
    mats,
    speed: 0,
  };
  root.userData.keeperAnim = anim;
  root.userData.keeperKey = keeperAppearanceKey(app);

  const tintHex = app.tint === 0xffffff ? (hostile ? 0xaa5544 : 0xc8e8ff) : app.tint;
  const bodyColor = new THREE.Color(tintHex);
  bodyColor.offsetHSL((dna(seed, 1) - 0.5) * 0.06, 0.05, hostile ? -0.25 : -0.08);
  const membrane = bodyColor.clone().offsetHSL(0.02, -0.05, 0.12);
  const eyeHue = new THREE.Color(hostile ? 0xff4422 : 0x7ee0ff);
  eyeHue.offsetHSL((dna(seed, 3) - 0.5) * 0.18, 0, 0);

  const bodyMat = new THREE.MeshLambertMaterial({
    color: bodyColor,
    emissive: bodyColor.clone().multiplyScalar(0.35),
    emissiveIntensity: 0.35 + app.glow * 0.4,
  });
  mats.push(bodyMat);
  const softMat = new THREE.MeshLambertMaterial({
    color: membrane,
    emissive: membrane.clone().multiplyScalar(0.25),
    emissiveIntensity: 0.2 + app.glow * 0.25,
  });
  mats.push(softMat);

  const growth = 0.82 + (tier - 1) * 0.28;
  root.scale.setScalar(growth);

  const headRx = 0.22 + dna(seed, 4) * 0.08 + tier * 0.035;
  const headRy = 0.16 + dna(seed, 5) * 0.05 + tier * 0.02;
  const headRz = 0.28 + dna(seed, 6) * 0.1 + tier * 0.04;

  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), bodyMat);
  head.scale.set(headRx, headRy, headRz);
  head.position.y = 0.22 + tier * 0.04;
  root.add(head);

  // Eye on top so the tilted camera reads it.
  const eyeR = 0.07 + dna(seed, 7) * 0.03 + tier * 0.008;
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeHue });
  mats.push(eyeMat);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 10, 8), eyeMat);
  eye.position.set(
    (dna(seed, 8) - 0.5) * 0.04,
    head.position.y + headRy * 0.72,
    headRz * 0.35
  );
  root.add(eye);
  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(eyeR * 0.42, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x0a0c12 })
  );
  mats.push(pupil.material as THREE.Material);
  pupil.position.copy(eye.position);
  pupil.position.y += eyeR * 0.15;
  pupil.position.z += eyeR * 0.45;
  root.add(pupil);

  // Segmented tail trailing −Z. Segment count from DNA (5–8).
  const segCount = 5 + Math.floor(dna(seed, 9) * 4);
  const tailLen = 0.16 + dna(seed, 10) * 0.06;
  let parent: THREE.Object3D = root;
  let zCursor = -headRz * 0.85;
  for (let i = 0; i < segCount; i++) {
    const t = i / Math.max(1, segCount - 1);
    const r = (0.09 - t * 0.055) * (0.85 + dna(seed, 11 + i) * 0.3);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), softMat);
    seg.scale.set(r * 1.15, r * 0.75, tailLen * (1.15 - t * 0.35));
    const holder = new THREE.Group();
    if (i === 0) {
      holder.position.set(0, head.position.y * 0.65, zCursor);
    } else {
      holder.position.set(0, 0, -tailLen * 0.95);
    }
    seg.position.set(0, 0, -tailLen * 0.35);
    holder.add(seg);
    parent.add(holder);
    anim.tail.push(holder);
    parent = holder;
    zCursor -= tailLen;
  }

  // Mid evolution: fins. Late: tentacles.
  if (tier >= 2) {
    const finCount = tier >= 4 ? 0 : 2;
    for (let i = 0; i < finCount; i++) {
      const side = i === 0 ? -1 : 1;
      const fin = new THREE.Mesh(
        new THREE.ConeGeometry(0.06 + tier * 0.01, 0.28 + tier * 0.04, 5),
        softMat
      );
      fin.rotation.z = side * (Math.PI / 2.4);
      fin.position.set(side * (headRx + 0.08), head.position.y, -0.02);
      root.add(fin);
    }
  }

  const tentacleBase = tier <= 2 ? 0 : tier === 3 ? 2 : tier === 4 ? 3 : 5;
  const tentacleCount = Math.min(
    7,
    tentacleBase + (dna(seed, 20) > 0.62 ? 1 : 0) + (app.accents.includes("gravity") ? 1 : 0)
  );
  for (let i = 0; i < tentacleCount; i++) {
    const a = (i / Math.max(1, tentacleCount)) * Math.PI * 2 + dna(seed, 21 + i);
    const len = 0.35 + dna(seed, 30 + i) * 0.25 + (tier - 3) * 0.08;
    const tent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.028 + tier * 0.004, len, 5),
      bodyMat
    );
    tent.position.set(
      Math.cos(a) * (headRx * 0.7),
      head.position.y * 0.4,
      Math.sin(a) * (headRz * 0.35)
    );
    tent.rotation.z = Math.cos(a) * 0.9;
    tent.rotation.x = Math.sin(a) * 0.6;
    // Pivot at the base: shift geometry up so rotation swings the tip.
    tent.geometry.translate(0, -len * 0.45, 0);
    root.add(tent);
    anim.tentacles.push(tent);
  }

  attachAccents(root, anim, app, bodyColor, headRx, head.position.y, mats);

  if (app.glow > 0.05 || tier >= 3) {
    const glowMat = new THREE.MeshBasicMaterial({
      color: bodyColor,
      transparent: true,
      opacity: 0.08 + app.glow * 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    mats.push(glowMat);
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(headRx, headRz) * (1.35 + tier * 0.08), 14, 10),
      glowMat
    );
    shell.position.y = head.position.y;
    root.add(shell);
    anim.glowShell = shell;
  }

  return root;
}

function attachAccents(
  root: THREE.Group,
  anim: KeeperAnim,
  app: KeeperMeshAppearance,
  color: THREE.Color,
  headRx: number,
  headY: number,
  mats: THREE.Material[]
): void {
  const bright = color.clone().lerp(new THREE.Color(0xffffff), 0.35);
  for (const accent of app.accents) {
    if (accent === "shield" || accent === "gravity") {
      const ringMat = new THREE.MeshBasicMaterial({
        color: accent === "gravity" ? 0x9b59b6 : bright,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      mats.push(ringMat);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(headRx * (accent === "gravity" ? 1.7 : 1.35), 0.015, 6, 20),
        ringMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = headY;
      root.add(ring);
      anim.tentacles.push(ring);
    } else if (accent === "fury") {
      for (let i = 0; i < 3; i++) {
        const spike = new THREE.Mesh(
          new THREE.ConeGeometry(0.03, 0.22, 4),
          new THREE.MeshLambertMaterial({ color: 0xff5533, emissive: 0x661100, emissiveIntensity: 0.4 })
        );
        mats.push(spike.material as THREE.Material);
        const a = (i / 3) * Math.PI * 2;
        spike.position.set(Math.cos(a) * headRx * 0.5, headY + 0.12, Math.sin(a) * 0.08);
        root.add(spike);
      }
    } else if (accent === "warp") {
      const hazeMat = new THREE.MeshBasicMaterial({
        color: 0xb07cff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      mats.push(hazeMat);
      const haze = new THREE.Mesh(new THREE.SphereGeometry(headRx * 1.8, 12, 8), hazeMat);
      haze.position.y = headY;
      root.add(haze);
      anim.glowShell = anim.glowShell ?? haze;
    } else if (accent === "heal") {
      const healMat = new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      mats.push(healMat);
      const aura = new THREE.Mesh(new THREE.SphereGeometry(headRx * 1.55, 12, 8), healMat);
      aura.position.y = headY;
      root.add(aura);
    } else if (accent === "beam" || accent === "haste") {
      const finMat = new THREE.MeshLambertMaterial({
        color: accent === "haste" ? 0xf1c40f : bright,
        emissive: accent === "haste" ? 0x886600 : bright,
        emissiveIntensity: 0.25,
      });
      mats.push(finMat);
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.08), finMat);
        fin.position.set(side * (headRx + 0.12), headY, accent === "haste" ? -0.2 : 0.05);
        root.add(fin);
      }
    }
  }
}

/**
 * Wag tail from movement speed; tentacles sway slower.
 * `attackLean` (0–1) pulls body tentacles / tail into a forward strike pose.
 */
export function tickKeeperMesh(
  root: THREE.Object3D,
  spin: number,
  speed = 0,
  attackLean = 0
): void {
  const anim = root.userData.keeperAnim as KeeperAnim | undefined;
  if (!anim) return;
  anim.speed = speed;
  const lean = Math.max(0, Math.min(1, attackLean));
  const moving = Math.min(1.4, speed / 4);
  const amp = 0.12 + moving * 0.55 * (1 - lean * 0.55);
  const rate = 2.2 + moving * 3.5;
  anim.tail.forEach((seg, i) => {
    const phase = spin * rate - i * 0.62;
    const t = i / Math.max(1, anim.tail.length - 1);
    // Strike: tip swings toward +Z (head) side with a rising arc.
    const leanYaw = lean * (0.15 - t * 0.55);
    const leanPitch = lean * (0.35 + t * 0.55);
    seg.rotation.y = Math.sin(phase) * amp * (0.35 + i * 0.12) + leanYaw;
    seg.rotation.x =
      Math.cos(phase * 0.8) * amp * 0.22 - leanPitch;
  });
  anim.tentacles.forEach((t, i) => {
    const phase = spin * (0.9 + i * 0.05) + i;
    if (t.userData.baseRotY == null) {
      t.userData.baseRotY = t.rotation.y;
      t.userData.baseRotZ = t.rotation.z;
      t.userData.baseRotX = t.rotation.x;
    }
    const swayY = Math.sin(phase) * (0.18 + moving * 0.12) * (1 - lean * 0.4);
    const swayZ = Math.cos(phase * 0.7) * 0.12 * (1 - lean * 0.35);
    // Reach forward (+ local lean on X) and flare outward on Z.
    const flare = lean * (0.45 + (i % 3) * 0.12);
    t.rotation.y = (t.userData.baseRotY as number) + swayY;
    t.rotation.z = (t.userData.baseRotZ as number) + swayZ + flare * (i % 2 === 0 ? 1 : -1);
    t.rotation.x =
      (t.userData.baseRotX as number) - lean * (0.55 + (i % 4) * 0.08);
  });
  if (anim.glowShell) {
    const mat = anim.glowShell.material as THREE.MeshBasicMaterial;
    if (mat && "opacity" in mat) {
      if (mat.userData.baseOpacity == null) mat.userData.baseOpacity = mat.opacity;
      const b = mat.userData.baseOpacity as number;
      mat.opacity = b + Math.sin(spin * 2) * 0.04 + lean * 0.06;
    }
    anim.glowShell.scale.setScalar(1 + Math.sin(spin * 1.4) * 0.03 + lean * 0.08);
  }
}

export function disposeKeeperMesh(root: THREE.Object3D): void {
  const anim = root.userData.keeperAnim as KeeperAnim | undefined;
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
