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
  });
}

/** Point a +Y primitive along `dir` (unit). */
function aimUp(mesh: THREE.Object3D, dir: THREE.Vector3): void {
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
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
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42 * s, 20, 14), bodyMat);
    cap.scale.set(1.35, 0.38, 1.35);
    cap.position.y = 0.22;
    root.add(cap);
    anim.bob.push(cap);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 12, 10), eyeMat);
    core.position.y = 0.28;
    root.add(core);
    anim.pulse.push(core);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + seed * 0.05;
      const len = 0.34 + (i % 3) * 0.06;
      const tendril = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, len, 2, 5), accentMat);
      const dir = new THREE.Vector3(Math.cos(a), -0.15, Math.sin(a));
      tendril.position.set(Math.cos(a) * 0.48, 0.16, Math.sin(a) * 0.48);
      aimUp(tendril, dir);
      root.add(tendril);
      anim.bob.push(tendril);
    }
  } else if (shape === "spore") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36 * s, 0.025, 6, 20), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    root.add(ring);
    const main = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 * s, 0), bodyMat);
    main.scale.y = 0.6;
    main.position.y = 0.24;
    root.add(main);
    anim.bob.push(main);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), i % 2 === 0 ? accentMat : bodyMat);
      lobe.position.set(Math.cos(a) * 0.36, 0.22, Math.sin(a) * 0.36);
      root.add(lobe);
      anim.bob.push(lobe);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), eyeMat);
    eye.position.set(0, 0.34, 0.08);
    root.add(eye);
    anim.pulse.push(eye);
  } else if (shape === "suit") {
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.36 * s, 0.1, 6), hullMat);
    deck.position.y = 0.18;
    root.add(deck);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18 * s, 14, 10), bodyMat);
    dome.scale.set(1, 0.55, 1);
    dome.position.y = 0.26;
    root.add(dome);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.06), eyeMat);
    visor.position.set(0, 0.28, 0.2);
    root.add(visor);
    anim.pulse.push(visor);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.12), accentMat);
    pack.position.set(0, 0.2, -0.28);
    root.add(pack);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 8), hullMat);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(side * 0.42, 0.16, -0.06);
      root.add(pod);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), eyeMat);
      flame.rotation.z = side * -Math.PI / 2;
      flame.position.set(side * 0.56, 0.16, -0.06);
      root.add(flame);
      anim.pulse.push(flame);
    }
  } else if (shape === "saucer") {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.52 * s, 0.46 * s, 0.07, 28), hullMat);
    disc.position.y = 0.2;
    root.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.5 * s, 0.035, 6, 28), accentMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.2;
    root.add(rim);
    anim.spin.push(rim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 16, 12), bodyMat);
    dome.scale.y = 0.55;
    dome.position.y = 0.28;
    root.add(dome);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
      lamp.position.set(Math.cos(a) * 0.4, 0.24, Math.sin(a) * 0.4);
      root.add(lamp);
      anim.pulse.push(lamp);
    }
  } else if (shape === "fighter") {
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.08 * s, 0.46 * s, 4, 8), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 0.22;
    root.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1 * s, 0.28, 8), hullMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.22, 0.4);
    root.add(nose);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), eyeMat);
    cockpit.scale.set(0.8, 0.45, 1.2);
    cockpit.position.set(0, 0.28, 0.08);
    root.add(cockpit);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.2), accentMat);
      wing.position.set(side * 0.36, 0.2, -0.04);
      wing.rotation.y = side * -0.5;
      root.add(wing);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8), bodyMat);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(side * 0.18, 0.2, -0.32);
      root.add(engine);
      const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 6), eyeMat);
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.set(side * 0.18, 0.2, -0.46);
      root.add(exhaust);
      anim.pulse.push(exhaust);
    }
  } else if (shape === "drone") {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.38 * s, 0.05, 8, 24), hullMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = 0.24;
    root.add(hoop);
    anim.spin.push(hoop);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 * s, 0), accentMat);
    core.position.y = 0.24;
    root.add(core);
    anim.pulse.push(core);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.06), bodyMat);
      arm.position.set(Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22);
      arm.rotation.y = -a;
      root.add(arm);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
      tip.position.set(Math.cos(a) * 0.38, 0.24, Math.sin(a) * 0.38);
      root.add(tip);
      anim.pulse.push(tip);
    }
  } else if (shape === "crystal") {
    const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13 * s, 0), eyeMat);
    heart.scale.set(1, 0.72, 1);
    heart.position.y = 0.22;
    root.add(heart);
    anim.pulse.push(heart);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.38 + (i % 2) * 0.08, 5),
        i % 2 === 0 ? bodyMat : accentMat
      );
      shard.position.set(Math.cos(a) * 0.28, 0.2, Math.sin(a) * 0.28);
      aimUp(shard, new THREE.Vector3(Math.cos(a), 0.45, Math.sin(a)));
      root.add(shard);
      anim.bob.push(shard);
    }
  } else {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.58 * s);
    wingShape.lineTo(0.78 * s, 0.3 * s);
    wingShape.lineTo(0.14 * s, 0.06 * s);
    wingShape.lineTo(0, 0.46 * s);
    wingShape.lineTo(-0.14 * s, 0.06 * s);
    wingShape.lineTo(-0.78 * s, 0.3 * s);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    wingGeo.rotateX(-Math.PI / 2);
    wingGeo.translate(0, 0.14, 0);
    const wing = new THREE.Mesh(wingGeo, bodyMat);
    root.add(wing);
    anim.bob.push(wing);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.78 * s), hullMat);
    ridge.position.set(0, 0.22, -0.02);
    root.add(ridge);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 10, 8), eyeMat);
    canopy.scale.set(0.65, 0.38, 1.35);
    canopy.position.set(0, 0.24, 0.28);
    root.add(canopy);
    anim.pulse.push(canopy);
    for (const side of [-1, 1]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.2, 7), hullMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(side * 0.58, 0.18, -0.18);
      root.add(nacelle);
      const exhaust = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), accentMat);
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.set(side * 0.58, 0.18, -0.34);
      root.add(exhaust);
      anim.pulse.push(exhaust);
    }
  }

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
    if (!o || !o.userData) continue;
    if (o.userData.baseY == null) o.userData.baseY = o.position.y;
    o.position.y = (o.userData.baseY as number) + Math.sin(spin * 2.2 + o.id) * 0.035;
  }
  for (const o of anim.spin) {
    if (!o || !o.userData) continue;
    if (o.userData.baseScale == null) o.userData.baseScale = o.scale.clone();
    const base = o.userData.baseScale as THREE.Vector3;
    const k = 1 + Math.sin(spin * 1.6) * 0.04;
    o.rotation.y = spin * 0.7;
    o.scale.set(base.x * k, base.y * k, base.z * k);
  }
  for (const o of anim.pulse) {
    if (!o || !o.userData) continue;
    if (o.userData.baseScale == null) o.userData.baseScale = o.scale.clone();
    const base = o.userData.baseScale as THREE.Vector3;
    const k = 1 + Math.sin(spin * 3.4) * 0.12;
    o.scale.set(base.x * k, base.y * k, base.z * k);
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
