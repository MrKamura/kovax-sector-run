import * as THREE from "three";

export type EnemyMeshStyle = {
  body: number;
  accent: number;
  eye: number;
};

/** Hostile space palettes — cold hulls, toxic slime, void glow. */
export const ENEMY_STYLES: EnemyMeshStyle[] = [
  { body: 0x3d6b9a, accent: 0x66aadd, eye: 0xffee88 },
  { body: 0x8b3a3a, accent: 0xff6644, eye: 0xffcc00 },
  { body: 0x2f7a4a, accent: 0x66dd88, eye: 0xffffaa },
  { body: 0x2a2a38, accent: 0x8866ff, eye: 0xff4466 },
  { body: 0x5a3a1a, accent: 0xd4a056, eye: 0xffeeaa },
  { body: 0x4a2060, accent: 0xcc66ff, eye: 0xaaffff },
  { body: 0x1a4a4a, accent: 0x44cccc, eye: 0xffaa66 },
  { body: 0x5a2028, accent: 0xff3355, eye: 0xffffff },
  { body: 0x1e2a40, accent: 0x4de1c2, eye: 0xffffff },
  { body: 0x403018, accent: 0xffaa33, eye: 0xffee88 },
  { body: 0x142018, accent: 0x88ff66, eye: 0xccffaa },
  { body: 0x301828, accent: 0xff66aa, eye: 0xffdde8 },
];

/**
 * Space-only silhouettes: floaters, suits, craft — never bipeds with arms/legs.
 */
export type EnemyShape =
  | "jelly"
  | "spore"
  | "suit"
  | "saucer"
  | "fighter"
  | "drone"
  | "crystal"
  | "ray";

export const ENEMY_SHAPES: EnemyShape[] = [
  "jelly",
  "spore",
  "suit",
  "saucer",
  "fighter",
  "drone",
  "crystal",
  "ray",
];

type EnemyAnim = {
  bob: THREE.Object3D[];
  spin: THREE.Object3D[];
  pulse: THREE.Object3D[];
};

function lambert(color: number, emissive: number, intensity: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    flatShading: true,
  });
}

/**
 * Procedural space hostile (unit-ish). Distinct from player keeper life-form.
 */
export function createEnemyMesh(
  style: EnemyMeshStyle = ENEMY_STYLES[0],
  shape: EnemyShape = "jelly",
  seed = 0
): THREE.Group {
  const root = new THREE.Group();
  const anim: EnemyAnim = { bob: [], spin: [], pulse: [] };
  root.userData.enemyAnim = anim;

  const bodyMat = lambert(style.body, style.accent, 0.18);
  const accentMat = lambert(style.accent, style.accent, 0.55);
  const eyeMat = lambert(style.eye, style.eye, 1.15);
  const hullMat = lambert(
    new THREE.Color(style.body).offsetHSL(0, -0.05, -0.12).getHex(),
    style.accent,
    0.12
  );

  const s = 0.9 + (seed % 5) * 0.03;

  if (shape === "jelly") {
    // Membrane + hanging tendrils — floating void jelly.
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), bodyMat);
    cap.position.y = 0.48;
    cap.scale.set(1.15, 0.75, 1.15);
    root.add(cap);
    anim.bob.push(cap);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.18 * s, 10, 8), eyeMat);
    core.position.y = 0.42;
    root.add(core);
    anim.pulse.push(core);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + seed * 0.1;
      const tendril = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.012, 0.42 + (i % 3) * 0.06, 5),
        accentMat
      );
      tendril.position.set(Math.cos(a) * 0.16, 0.18, Math.sin(a) * 0.16);
      tendril.rotation.z = Math.cos(a) * 0.25;
      tendril.rotation.x = Math.sin(a) * 0.25;
      root.add(tendril);
      anim.bob.push(tendril);
    }
  } else if (shape === "spore") {
    // Cluster of floating amoeba blobs — no limbs.
    const main = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32 * s, 1), bodyMat);
    main.position.y = 0.4;
    root.add(main);
    anim.bob.push(main);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 2) * 0.03, 10, 8), accentMat);
      lobe.position.set(Math.cos(a) * 0.28, 0.36 + (i % 2) * 0.08, Math.sin(a) * 0.28);
      root.add(lobe);
      anim.bob.push(lobe);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeMat);
    eye.position.set(0, 0.52, 0.28);
    root.add(eye);
  } else if (shape === "suit") {
    // Sealed EVA pod / spacesuit torso — helmet + thrusters, no arms/legs.
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22 * s, 0.28 * s, 6, 10), hullMat);
    torso.position.y = 0.4;
    root.add(torso);
    anim.bob.push(torso);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 12, 10), bodyMat);
    helm.position.y = 0.72;
    root.add(helm);
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      eyeMat
    );
    visor.position.set(0, 0.72, 0.1);
    visor.rotation.x = Math.PI / 2;
    root.add(visor);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.12), accentMat);
    pack.position.set(0, 0.42, -0.2);
    root.add(pack);
    for (const side of [-1, 1]) {
      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 6), hullMat);
      thruster.position.set(side * 0.12, 0.28, -0.28);
      thruster.rotation.x = Math.PI / 2;
      root.add(thruster);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), eyeMat);
      flame.position.set(side * 0.12, 0.28, -0.4);
      flame.rotation.x = Math.PI / 2;
      root.add(flame);
      anim.pulse.push(flame);
    }
  } else if (shape === "saucer") {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.48 * s, 0.48 * s, 0.08, 20), hullMat);
    disc.position.y = 0.28;
    root.add(disc);
    anim.spin.push(disc);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), bodyMat);
    dome.position.y = 0.34;
    root.add(dome);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.4 * s, 0.03, 6, 24),
      accentMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.28;
    root.add(ring);
    anim.spin.push(ring);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), eyeMat);
    lamp.position.y = 0.48;
    root.add(lamp);
    anim.pulse.push(lamp);
  } else if (shape === "fighter") {
    // Compact starfighter — hull + fins + engine, no crew silhouette.
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.18 * s, 0.7 * s, 6), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.set(0, 0.32, 0.05);
    root.add(hull);
    anim.bob.push(hull);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), eyeMat);
    cockpit.position.set(0, 0.4, 0.12);
    root.add(cockpit);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.18), accentMat);
      wing.position.set(side * 0.28, 0.3, -0.05);
      wing.rotation.z = side * 0.15;
      root.add(wing);
    }
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 8), bodyMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(0, 0.3, -0.32);
    root.add(engine);
    const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 6), eyeMat);
    exhaust.rotation.x = -Math.PI / 2;
    exhaust.position.set(0, 0.3, -0.48);
    root.add(exhaust);
    anim.pulse.push(exhaust);
  } else if (shape === "drone") {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 * s, 0), hullMat);
    core.position.y = 0.4;
    root.add(core);
    anim.spin.push(core);
    const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34 * s, 0), bodyMat);
    shell.position.y = 0.4;
    shell.scale.setScalar(0.85);
    root.add(shell);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 4), accentMat);
      antenna.position.set(Math.cos(a) * 0.2, 0.62, Math.sin(a) * 0.2);
      root.add(antenna);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      tip.position.set(Math.cos(a) * 0.2, 0.78, Math.sin(a) * 0.2);
      root.add(tip);
      anim.pulse.push(tip);
    }
  } else if (shape === "crystal") {
    for (let i = 0; i < 5; i++) {
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.08 + (i % 3) * 0.02, 0.36 + (i % 2) * 0.12, 5),
        i % 2 === 0 ? bodyMat : accentMat
      );
      const a = (i / 5) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.12, 0.35 + (i % 3) * 0.06, Math.sin(a) * 0.12);
      shard.rotation.z = Math.cos(a) * 0.4;
      shard.rotation.x = Math.sin(a) * 0.35;
      root.add(shard);
      anim.bob.push(shard);
    }
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), eyeMat);
    heart.position.y = 0.4;
    root.add(heart);
    anim.pulse.push(heart);
    anim.spin.push(heart);
  } else {
    // ray — flat space manta / skimmer wing, no legs.
    const wing = new THREE.Mesh(new THREE.ConeGeometry(0.55 * s, 0.12, 4), bodyMat);
    wing.rotation.x = Math.PI / 2;
    wing.rotation.z = Math.PI / 4;
    wing.position.y = 0.28;
    wing.scale.set(1, 0.35, 1.4);
    root.add(wing);
    anim.bob.push(wing);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14 * s, 10, 8), hullMat);
    head.position.set(0, 0.3, 0.32);
    root.add(head);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMat);
    eye.position.set(0, 0.34, 0.44);
    root.add(eye);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 5), accentMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.26, -0.4);
    root.add(tail);
  }

  // Soft hostile haze
  const haze = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 12, 10),
    new THREE.MeshBasicMaterial({
      color: style.accent,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  haze.position.y = 0.38;
  root.add(haze);
  anim.spin.push(haze);

  return root;
}

export function enemyStyleForTextureKey(textureKey: string): {
  style: EnemyMeshStyle;
  shape: EnemyShape;
  seed: number;
} {
  let hash = 0;
  for (let i = 0; i < textureKey.length; i++) {
    hash = (hash * 31 + textureKey.charCodeAt(i)) | 0;
  }
  const h = Math.abs(hash);
  return {
    style: ENEMY_STYLES[h % ENEMY_STYLES.length],
    shape: ENEMY_SHAPES[h % ENEMY_SHAPES.length],
    seed: h,
  };
}

/** Prefer a stable shape per known texture family (space role). */
export function enemyShapeForTextureKey(textureKey: string): EnemyShape {
  const k = textureKey.toLowerCase();
  if (k.includes("mushnub") || k.includes("pink") || k.includes("green_3") || k.includes("glub") || k.includes("spore"))
    return "spore";
  if (k.includes("chicken") || k.includes("frog") || k.includes("fish") || k.includes("birb") || k.includes("ray") || k.includes("squidle"))
    return "ray";
  if (k.includes("suit") || k.includes("goblin") || k.includes("orc") || k.includes("yeti") || k.includes("wizard") || k.includes("goleling"))
    return "suit";
  if (k.includes("saucer") || k.includes("cactoro") || k.includes("alpaking") || k.includes("mushroom_king"))
    return "saucer";
  if (k.includes("fighter") || k.includes("dragon") || k.includes("alt_red") || k.includes("armabee") || k.includes("giant"))
    return "fighter";
  if (k.includes("drone") || k.includes("black_4") || k.includes("ghost") || k.includes("hywirl") || k.includes("alt_black"))
    return "drone";
  if (k.includes("crystal") || k.includes("blue_1") || k.includes("alt_blue") || k.includes("demon"))
    return "crystal";
  if (k.includes("jelly") || k.includes("blob") || k.includes("spiky"))
    return "jelly";
  return enemyStyleForTextureKey(textureKey).shape;
}

export function tickEnemyMesh(root: THREE.Object3D, spin: number): void {
  const anim = root.userData.enemyAnim as EnemyAnim | undefined;
  if (!anim) return;
  for (const o of anim.bob) {
    if (o.userData.baseY == null) o.userData.baseY = o.position.y;
    o.position.y = (o.userData.baseY as number) + Math.sin(spin * 2.2 + o.id) * 0.035;
  }
  for (const o of anim.spin) {
    o.rotation.y = spin * 0.7;
    o.scale.setScalar(1 + Math.sin(spin * 1.6) * 0.04);
  }
  for (const o of anim.pulse) {
    const base = 1 + Math.sin(spin * 3.4) * 0.12;
    o.scale.setScalar(base);
  }
}

export function disposeEnemyMesh(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) m?.dispose();
  });
}
