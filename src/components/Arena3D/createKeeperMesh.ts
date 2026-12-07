import * as THREE from "three";
import type {
  KeeperAccent,
  KeeperArchetype,
  KeeperSizeTier,
} from "../../../server/game/shared/keeperAppearance";
import { getCystTexture } from "./createCystTexture";
import { createFresnelMaterial } from "./createFresnelMaterial";

export type KeeperMeshAppearance = {
  sizeTier: KeeperSizeTier;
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
 * One alien organism, head forward +Z. The cyst unfolds:
 * cyst → sprout → crown → spindle → relic. Tier 6 ruptures into a rift.
 * `dnaSeed` biases proportions so each player looks distinct.
 */
export function createKeeperMesh(opts: KeeperMeshOpts): THREE.Group {
  const app = opts.appearance ?? DEFAULT_APP;
  if (app.sizeTier >= 6) {
    return createMonsterKeeperMesh(opts);
  }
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

  const ctx: BodyCtx = {
    root,
    anim,
    mats,
    bodyMat,
    softMat,
    seed,
    eyeHue,
  };
  const anchor =
    tier <= 1
      ? buildCyst(ctx)
      : tier === 2
        ? buildSprout(ctx)
        : tier === 3
          ? buildCrown(ctx)
          : tier === 4
            ? buildSpindle(ctx)
            : buildRelic(ctx);

  const growth = tier <= 1 ? 0.85 : tier === 2 ? 1.15 : tier === 3 ? 1.25 : tier === 4 ? 1.2 : 1.45;
  root.scale.setScalar(growth);

  attachArchetypeSilhouette(
    root,
    anim,
    app.archetype,
    seed,
    bodyMat,
    anchor.rx,
    anchor.rz,
    anchor.y,
    anchor.z ?? 0
  );
  attachAccents(root, anim, app, bodyColor, anchor.rx, anchor.y, mats, anchor.z ?? 0);
  return root;
}

type BodyCtx = {
  root: THREE.Group;
  anim: KeeperAnim;
  mats: THREE.Material[];
  bodyMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial;
  softMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshPhysicalMaterial;
  seed: number;
  eyeHue: THREE.Color;
};

type Anchor = { rx: number; rz: number; y: number; z?: number };

function addEye(
  ctx: BodyCtx,
  r: number,
  x: number,
  y: number,
  z: number
): void {
  const eyeMat = new THREE.MeshBasicMaterial({ color: ctx.eyeHue });
  ctx.mats.push(eyeMat);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), eyeMat);
  eye.position.set(x, y, z);
  ctx.root.add(eye);
  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.42, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x0a0c12 })
  );
  ctx.mats.push(pupil.material as THREE.Material);
  pupil.position.set(x, y + r * 0.1, z + r * 0.35);
  ctx.root.add(pupil);
}

function addCrystal(
  ctx: BodyCtx,
  r: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material = ctx.bodyMat
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
  mesh.scale.set(1, 0.62, 1);
  mesh.position.set(x, y, z);
  ctx.root.add(mesh);
  return mesh;
}

/** Round hull along an XZ curve. Up stays world +Y so the back doesn't twist. */
function hullGeometry(points: THREE.Vector3[], radiusAt: (t: number) => number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.2);
  const seg = 40;
  const rad = 8;
  const up = new THREE.Vector3(0, 1, 0);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(up, tan);
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
    side.normalize();
    const lift = new THREE.Vector3().crossVectors(tan, side).normalize();
    const r = radiusAt(t);
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      positions.push(
        p.x + side.x * c * r + lift.x * s * r * 0.7,
        p.y + side.y * c * r + lift.y * s * r * 0.7,
        p.z + side.z * c * r + lift.z * s * r * 0.7
      );
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j;
      const b = a + rad + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Tier 1 — sealed cyst. Six buds sit on the membrane; later they open. */
/**
 * Enhanced cyst — living organic capsule with bioluminescent internals.
 * Multi-layered: pulsing core, translucent membrane, vein network,
 * crystal growths, energy filaments, and a central eye.
 */
function buildCyst(ctx: BodyCtx): Anchor {
  const seed = ctx.seed;

  // Palette derived from archetype tint
  const baseColor = ctx.bodyMat.color.clone();
  const deepColor = baseColor.clone().offsetHSL(0, 0.1, -0.15);
  const glowColor = baseColor.clone().offsetHSL(0.05, 0.3, 0.2);
  const veinColor = new THREE.Color(0x4eecd4).lerp(glowColor, 0.3);

  // === LAYER 1: Outer membrane (double shell) ===
  // Inner shell — thicker, more opaque, with procedural texture
  const innerShellGeo = new THREE.SphereGeometry(0.30, 20, 16);
  deformSphereOrganic(innerShellGeo, seed, 0.15, 0.88);
  
  // Get procedural texture for this seed
  const cystTexture = getCystTexture(seed);
  
  const innerShellMat = new THREE.MeshPhysicalMaterial({
    color: deepColor,
    map: cystTexture, // Apply procedural texture
    transparent: true,
    opacity: 0.55,
    roughness: 0.35,
    metalness: 0.05,
    transmission: 0.3,
    thickness: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(innerShellMat);
  const innerShell = new THREE.Mesh(innerShellGeo, innerShellMat);
  innerShell.position.y = 0.16;
  innerShell.scale.set(1, 0.92, 1);
  innerShell.userData.isBreathing = true; // Mark for breathing animation
  ctx.root.add(innerShell);

  // Outer shell — thinner, more transparent, with fresnel edge glow
  const outerShellGeo = new THREE.SphereGeometry(0.36, 18, 14);
  deformSphereOrganic(outerShellGeo, seed + 50, 0.10, 0.85);
  
  // Use fresnel material for edge glow effect
  const fresnelColor = new THREE.Color(0x7ee0ff); // Cyan glow
  const outerShellMat = createFresnelMaterial(baseColor, fresnelColor, {
    opacity: 0.3,
    fresnelPower: 2.5,
    fresnelIntensity: 1.2,
  });
  ctx.mats.push(outerShellMat);
  const outerShell = new THREE.Mesh(outerShellGeo, outerShellMat);
  outerShell.position.y = 0.16;
  outerShell.scale.set(1, 0.88, 1);
  outerShell.userData.isBreathing = true; // Mark for breathing animation
  ctx.root.add(outerShell);

  // === LAYER 2: Pulsing crystalline core ===
  // Bright inner heart that pulses
  const coreGeo = new THREE.IcosahedronGeometry(0.10, 2);
  const coreMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor.clone().multiplyScalar(1.2),
    emissiveIntensity: 1.5,
    roughness: 0.05,
    metalness:0.4,
    flatShading: true,
  });
  ctx.mats.push(coreMat);
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.set(0, 0.18, 0);
  core.scale.set(1, 1.3, 1);
  core.userData.isCore = true; // Mark for pulsation animation
  ctx.root.add(core);

  // Secondary dimmer core shell
  const coreShellGeo = new THREE.IcosahedronGeometry(0.15, 1);
  const coreShellMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone().offsetHSL(0, 0.15, 0.05),
    emissive: baseColor.clone().multiplyScalar(0.5),
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.2,
    flatShading: true,
    transparent: true,
    opacity: 0.7,
  });
  ctx.mats.push(coreShellMat);
  const coreShell = new THREE.Mesh(coreShellGeo, coreShellMat);
  coreShell.position.set(0, 0.18, 0);
  coreShell.scale.set(1, 1.15, 1);
  ctx.root.add(coreShell);

  // === LAYER 3: Bioluminescent vein network ===
  const veinMat = new THREE.MeshBasicMaterial({
    color: veinColor,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(veinMat);

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + dna(seed, 100 + i) * 0.6;
    const radius = 0.16 + dna(seed, 110 + i) * 0.10;
    const height = 0.06 + dna(seed, 120 + i) * 0.14;
    const twist = 0.6 + dna(seed, 140 + i) * 0.8;

    const points: THREE.Vector3[] = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8;
      const a = angle + t * Math.PI * twist;
      const r = radius * (1 - t * 0.25);
      const y = height * Math.sin(t * Math.PI) * (1 + Math.sin(t * 4 + seed) * 0.15);
      points.push(new THREE.Vector3(
        Math.cos(a) * r,
        y,
        Math.sin(a) * r
      ));
    }

    const curve = new THREE.CatmullRomCurve3(points);
    const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.006 + dna(seed, 130 + i) * 0.005, 5, false);
    const vein = new THREE.Mesh(tubeGeo, veinMat);
    vein.position.y = 0.14;
    ctx.root.add(vein);
  }

  // === LAYER 4: Crystal growths (larger, more varied) ===
  const crystalMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone().offsetHSL(0.08, 0.2, 0.12),
    emissive: baseColor.clone().multiplyScalar(0.5),
    emissiveIntensity: 0.7,
    roughness: 0.1,
    metalness: 0.3,
    flatShading: true,
  });
  ctx.mats.push(crystalMat);

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + dna(seed, 200 + i);
    const elevation = dna(seed, 210 + i) * 0.5 - 0.25;
    const size = 0.035 + dna(seed, 220 + i) * 0.04;
    const stretch = 1.2 + dna(seed, 230 + i) * 1.0;

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(size, 0),
      crystalMat
    );
    crystal.scale.set(0.5, stretch, 0.5);

    const r = 0.26 + dna(seed, 260 + i) * 0.06;
    crystal.position.set(
      Math.sin(a) * r,
      0.16 + elevation * 0.12,
      Math.cos(a) * r
    );
    crystal.rotation.set(
      dna(seed, 240 + i) * 0.6,
      a + dna(seed, 270 + i) * 0.3,
      dna(seed, 250 + i) * 0.4
    );
    ctx.root.add(crystal);
  }

  // === LAYER 5: Energy filaments (longer, more animated) ===
  const filamentMat = new THREE.MeshBasicMaterial({
    color: 0xb7fff2,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(filamentMat);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + dna(seed, 300 + i);
    const length = 0.10 + dna(seed, 310 + i) * 0.12;
    const tilt = 0.8 + dna(seed, 320 + i) * 0.6;

    const filament = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.001, length, 4),
      filamentMat
    );
    filament.position.set(
      Math.sin(a) * 0.32,
      0.10 + dna(seed, 330 + i) * 0.04,
      Math.cos(a) * 0.32
    );
    filament.rotation.z = Math.sin(a) * tilt;
    filament.rotation.x = Math.cos(a) * tilt;
    ctx.root.add(filament);
    ctx.anim.tentacles.push(filament);
  }

  // === LAYER 6: Central eye ===
  addEye(ctx, 0.055, 0, 0.27, 0.02);

  // === Ambient glow ring (wider, softer) ===
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xb7fff2,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(ringMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.012, 8, 36), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.08;
  ctx.root.add(ring);

  // === Secondary glow ring (tilted) ===
  const ring2Mat = new THREE.MeshBasicMaterial({
    color: veinColor,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(ring2Mat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.008, 6, 28), ring2Mat);
  ring2.rotation.x = Math.PI / 2 + 0.4;
  ring2.rotation.z = 0.3;
  ring2.position.y = 0.18;
  ctx.root.add(ring2);

  // === Movement animation hooks ===
  // Mark root as cyst for special animation
  ctx.root.userData.isCyst = true;
  // Store references for tickKeeperMesh to animate
  ctx.anim.tail.push(innerShell); // Outer shells sway
  ctx.anim.tail.push(outerShell);
  ctx.anim.tentacles.push(core); // Core pulses
  ctx.anim.tentacles.push(coreShell);

  return { rx: 0.42, rz: 0.42, y: 0.16 };
}

/** Deform a sphere geometry with organic noise. */
function deformSphereOrganic(
  geo: THREE.SphereGeometry,
  seed: number,
  strength: number,
  yScale: number
): void {
  const positions = geo.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const noise =
      Math.sin(x * 7 + seed) *
      Math.cos(y * 5 + seed * 1.7) *
      Math.sin(z * 6 + seed * 0.8);
    const displacement = 1 + noise * strength;
    positions.setXYZ(i, x * displacement, y * displacement * yScale, z * displacement);
  }
  geo.computeVertexNormals();
}

/**
 * Enhanced sprout — the cyst ruptures forward:
 * - Cracked outer shell (fragmented, falling away)
 * - Emerging crystal prow (elongated, glowing)
 * - Membrane wings (animated, translucent)
 * - Energy tendrils (reaching forward)
 * - Exposed inner core (pulsing brightly)
 */
function buildSprout(ctx: BodyCtx): Anchor {
  const seed = ctx.seed;
  
  // === LAYER 1: Cracked shell fragments ===
  // Pieces of the old cyst breaking apart
  const fragmentMat = new THREE.MeshStandardMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(0, -0.1, -0.1),
    roughness: 0.4,
    metalness: 0.2,
    flatShading: true,
  });
  ctx.mats.push(fragmentMat);
  
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + dna(seed, 400 + i);
    const dist = 0.25 + dna(seed, 410 + i) * 0.1;
    const size = 0.06 + dna(seed, 420 + i) * 0.04;
    
    // Irregular shard shape
    const shard = new THREE.Mesh(
      new THREE.TetrahedronGeometry(size, 0),
      fragmentMat
    );
    shard.scale.set(
      0.8 + dna(seed, 430 + i) * 0.4,
      0.5 + dna(seed, 440 + i) * 0.3,
      1.2 + dna(seed, 450 + i) * 0.5
    );
    shard.position.set(
      Math.sin(a) * dist,
      0.12 - dna(seed, 460 + i) * 0.05,
      Math.cos(a) * dist - 0.1
    );
    shard.rotation.set(
      dna(seed, 470 + i) * 0.8,
      a + dna(seed, 480 + i) * 0.5,
      dna(seed, 490 + i) * 0.6
    );
    ctx.root.add(shard);
  }
  
  // === LAYER 2: Emerging crystal prow ===
  // The main forward growth - elongated and glowing
  const prowMat = new THREE.MeshStandardMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(0.05, 0.15, 0.1),
    emissive: ctx.bodyMat.color.clone().multiplyScalar(0.7),
    emissiveIntensity: 0.9,
    roughness: 0.1,
    metalness: 0.4,
    flatShading: true,
  });
  ctx.mats.push(prowMat);
  
  // Main crystal body
  const prow = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.35, 6),
    prowMat
  );
  prow.scale.set(0.7, 1, 1.8);
  prow.rotation.x = Math.PI / 2;
  prow.position.set(0, 0.16, 0.28);
  ctx.root.add(prow);
  
  // Secondary crystals flanking the prow
  for (const side of [-1, 1] as const) {
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.06, 0),
      prowMat
    );
    crystal.scale.set(0.5, 0.8, 1.4);
    crystal.position.set(side * 0.12, 0.14, 0.2);
    crystal.rotation.z = side * 0.3;
    ctx.root.add(crystal);
  }
  
  // === LAYER 3: Membrane wings ===
  // Translucent fins extending from the sides
  const membraneMat = new THREE.MeshPhysicalMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(0.02, 0.1, 0.15),
    transparent: true,
    opacity: 0.4,
    roughness: 0.3,
    transmission: 0.5,
    thickness: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(membraneMat);
  
  for (const side of [-1, 1] as const) {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * 0.1, 0.12, 0);
    
    // Multiple membrane segments
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const width = 0.15 * (1 - t * 0.3);
      const length = 0.2 + t * 0.1;
      
      const membrane = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length, 4, 4),
        membraneMat
      );
      
      // Add wave deformation
      const pos = membrane.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j);
        const y = pos.getY(j);
        const wave = Math.sin(x * 10 + seed) * Math.cos(y * 8) * 0.02;
        pos.setZ(j, wave);
      }
      pos.needsUpdate = true;
      membrane.geometry.computeVertexNormals();
      
      membrane.position.set(
        side * (0.08 + i * 0.04),
        0,
        -i * 0.08
      );
      membrane.rotation.y = side * (0.3 + i * 0.15);
      membrane.rotation.z = side * 0.2;
      wingGroup.add(membrane);
    }
    
    ctx.root.add(wingGroup);
    ctx.anim.tail.push(wingGroup);
  }
  
  // === LAYER 4: Energy tendrils ===
  // Reaching forward from the prow
  const tendrilMat = new THREE.MeshBasicMaterial({
    color: 0x7ee0ff,
    transparent: true,
    opacity: 0.6,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(tendrilMat);
  
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 0.6 - Math.PI * 0.3;
    const length = 0.15 + dna(seed, 500 + i) * 0.1;
    
    const tendril = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.002, length, 4),
      tendrilMat
    );
    tendril.position.set(
      Math.sin(a) * 0.15,
      0.14,
      0.35 + Math.cos(a) * 0.05
    );
    tendril.rotation.z = Math.sin(a) * 0.8;
    tendril.rotation.x = -0.5;
    ctx.root.add(tendril);
    ctx.anim.tentacles.push(tendril);
  }
  
  // === LAYER 5: Exposed inner core ===
  // Bright pulsing center visible through the cracks
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: ctx.bodyMat.color.clone().multiplyScalar(1.2),
    emissiveIntensity: 1.5,
    roughness: 0,
    metalness: 0.5,
  });
  ctx.mats.push(coreMat);
  
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.08, 1),
    coreMat
  );
  core.position.set(0, 0.18, 0.05);
  core.scale.set(1, 1.1, 1);
  ctx.root.add(core);
  
  // === Central eye ===
  addEye(ctx, 0.045, 0, 0.22, 0.24);
  
  return { rx: 0.3, rz: 0.4, y: 0.16, z: 0.28 };
}

/**
 * Enhanced crown — radial bloom with layered petals:
 * - Central crystal core (large, faceted, glowing)
 * - Multi-layer petal crown (inner + outer rings)
 * - Bioluminescent veins (radiating outward)
 * - Floating spore orbs (animated)
 * - Energy filaments (swaying tendrils)
 */
function buildCrown(ctx: BodyCtx): Anchor {
  const seed = ctx.seed;
  
  // === LAYER 1: Central crystal core ===
  // Large faceted crystal at the center
  const coreMat = new THREE.MeshStandardMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(0, 0.15, 0.1),
    emissive: ctx.bodyMat.color.clone().multiplyScalar(0.8),
    emissiveIntensity: 1.0,
    roughness: 0.05,
    metalness: 0.4,
    flatShading: true,
  });
  ctx.mats.push(coreMat);
  
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.18, 1),
    coreMat
  );
  core.scale.set(1, 1.3, 1);
  core.position.set(0, 0.18, 0);
  ctx.root.add(core);
  
  // === LAYER 2: Inner petal ring ===
  // Smaller petals close to the core
  const innerPetalMat = new THREE.MeshStandardMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(0.03, 0.1, 0.05),
    emissive: ctx.bodyMat.color.clone().multiplyScalar(0.4),
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.2,
    flatShading: true,
  });
  ctx.mats.push(innerPetalMat);
  
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.25, 4),
      innerPetalMat
    );
    petal.scale.set(0.5, 1, 1.5);
    petal.position.set(
      Math.sin(a) * 0.22,
      0.16,
      Math.cos(a) * 0.22
    );
    petal.rotation.y = a;
    petal.rotation.x = -0.3;
    ctx.root.add(petal);
  }
  
  // === LAYER 3: Outer petal ring ===
  // Larger petals extending outward
  const outerPetalMat = new THREE.MeshPhysicalMaterial({
    color: ctx.bodyMat.color.clone().offsetHSL(-0.02, 0.08, 0.12),
    transparent: true,
    opacity: 0.7,
    roughness: 0.3,
    transmission: 0.3,
    thickness: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(outerPetalMat);
  
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const petal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.35, 3, 5),
      outerPetalMat
    );
    
    // Add organic wave deformation
    const pos = petal.geometry.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j);
      const y = pos.getY(j);
      const wave = Math.sin(x * 8 + seed) * Math.cos(y * 6) * 0.03;
      pos.setZ(j, wave);
    }
    pos.needsUpdate = true;
    petal.geometry.computeVertexNormals();
    
    petal.position.set(
      Math.sin(a) * 0.38,
      0.14,
      Math.cos(a) * 0.38
    );
    petal.rotation.y = a;
    petal.rotation.x = -0.5;
    ctx.root.add(petal);
  }
  
  // === LAYER 4: Bioluminescent veins ===
  // Glowing lines radiating from center
  const veinMat = new THREE.MeshBasicMaterial({
    color: 0x7ee0ff,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(veinMat);
  
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const length = 0.3 + dna(seed, 600 + i) * 0.1;
    
    const vein = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.002, length, 4),
      veinMat
    );
    vein.position.set(
      Math.sin(a) * 0.25,
      0.12,
      Math.cos(a) * 0.25
    );
    vein.rotation.z = Math.sin(a) * 1.2;
    vein.rotation.x = Math.cos(a) * 1.2;
    ctx.root.add(vein);
    ctx.anim.tentacles.push(vein);
  }
  
  // === LAYER 5: Floating spore orbs ===
  // Small glowing spheres hovering around
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xb7fff2,
    emissive: 0x7ee0ff,
    emissiveIntensity: 0.8,
    roughness: 0,
    metalness: 0.3,
  });
  ctx.mats.push(orbMat);
  
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + dna(seed, 700 + i);
    const radius = 0.35 + dna(seed, 710 + i) * 0.1;
    const height = 0.2 + dna(seed, 720 + i) * 0.1;
    const size = 0.025 + dna(seed, 730 + i) * 0.015;
    
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(size, 8, 6),
      orbMat
    );
    orb.position.set(
      Math.cos(a) * radius,
      height,
      Math.sin(a) * radius
    );
    ctx.root.add(orb);
    ctx.anim.tentacles.push(orb);
  }
  
  // === Eyes on forward petals ===
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 0.8 - Math.PI * 0.4;
    if (Math.cos(a) > 0) {
      addEye(ctx, 0.025, Math.sin(a) * 0.32, 0.2, Math.cos(a) * 0.32);
    }
  }
  
  // === Ambient glow ring ===
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xb7fff2,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  ctx.mats.push(ringMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.012, 8, 36), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  ctx.root.add(ring);
  
  return { rx: 0.5, rz: 0.5, y: 0.16 };
}

/**
 * Tiers 4–5 — the crown stretches into a spindle. The relic is that same hull, cracked.
 */
function buildAxisBody(ctx: BodyCtx, cracked: boolean): Anchor {
  const sway = 0.85 + dna(ctx.seed, 7) * 0.3;
  const spine: THREE.Vector3[] = [];
  const knots = 6;
  const length = cracked ? 1.55 : 1.35;
  const z0 = 0.48;
  for (let i = 0; i < knots; i++) {
    const t = i / (knots - 1);
    const a = t * Math.PI * (cracked ? 1.6 : 1.15) + dna(ctx.seed, 9);
    spine.push(
      new THREE.Vector3(
        Math.sin(a) * 0.035 * sway * (cracked ? 1.4 : 1),
        0.15 - t * 0.04,
        z0 - t * length
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(spine, false, "catmullrom", 0.2);
  const radiusAt = (t: number) => 0.045 + Math.sin(t * Math.PI) * (cracked ? 0.13 : 0.1);
  ctx.root.add(new THREE.Mesh(hullGeometry(spine, radiusAt), ctx.bodyMat));

  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(radiusAt(t) + 0.025, 0.012, 6, 16),
      ctx.softMat
    );
    rib.position.copy(p);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    ctx.root.add(rib);
  }

  const prow = curve.getPointAt(0);
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(cracked ? 0.16 : 0.13, 0), ctx.softMat);
  crystal.scale.set(0.7, 0.45, 1.7);
  crystal.position.set(prow.x, prow.y, prow.z + 0.16);
  ctx.root.add(crystal);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const petal = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), ctx.softMat);
    petal.scale.set(0.4, 0.24, 1.15);
    petal.position.set(prow.x + Math.sin(a) * 0.16, prow.y, prow.z - 0.02);
    petal.rotation.y = a;
    ctx.root.add(petal);
  }

  const eyeAt = curve.getPointAt(0.2);
  addEye(ctx, 0.032, eyeAt.x, eyeAt.y + 0.1, eyeAt.z + 0.02);
  addEye(ctx, 0.024, eyeAt.x - 0.07, eyeAt.y + 0.06, eyeAt.z - 0.02);
  addEye(ctx, 0.024, eyeAt.x + 0.07, eyeAt.y + 0.06, eyeAt.z - 0.02);

  if (cracked) {
    for (let i = 0; i < 5; i++) {
      const t = 0.24 + i * 0.12;
      const p = curve.getPointAt(Math.min(0.96, t));
      const side = i % 2 === 0 ? 1 : -1;
      const plate = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), ctx.bodyMat);
      plate.scale.set(0.5, 0.28, 1.15);
      plate.position.set(
        p.x + side * (0.2 + dna(ctx.seed, 20 + i) * 0.05),
        p.y + 0.06,
        p.z
      );
      plate.rotation.y = side * 0.7;
      ctx.root.add(plate);
    }
    const second = curve.getPointAt(0.55);
    addCrystal(ctx, 0.08, second.x + 0.18, second.y + 0.06, second.z, ctx.softMat);
    addEye(ctx, 0.022, second.x + 0.18, second.y + 0.16, second.z);
    for (let i = 0; i < 3; i++) {
      const t = 0.32 + i * 0.16;
      const p = curve.getPointAt(t);
      const side = i === 1 ? -1 : 1;
      const hook = new THREE.Group();
      hook.position.set(p.x + side * 0.18, p.y + 0.02, p.z);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.16, 2, 5), ctx.softMat);
      upper.rotation.z = side * 1.0;
      hook.add(upper);
      const tip = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.12, 2, 5), ctx.bodyMat);
      tip.position.set(side * 0.12, 0.05, -0.02);
      tip.rotation.z = side * -0.35;
      hook.add(tip);
      ctx.root.add(hook);
      ctx.anim.tentacles.push(hook);
    }
  }

  const tip = curve.getPointAt(1);
  const before = curve.getPointAt(0.92);
  const tail = new THREE.Group();
  tail.position.copy(tip);
  tail.rotation.y = Math.atan2(tip.x - before.x, tip.z - before.z);
  const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.004, 0.32, 5), ctx.softMat);
  strand.rotation.x = -Math.PI / 2;
  strand.position.z = -0.14;
  tail.add(strand);
  ctx.root.add(tail);
  ctx.anim.tail.push(tail);

  return { rx: 0.24, rz: 0.2, y: 0.16, z: prow.z + 0.14 };
}

function buildSpindle(ctx: BodyCtx): Anchor {
  return buildAxisBody(ctx, false);
}

function buildRelic(ctx: BodyCtx): Anchor {
  return buildAxisBody(ctx, true);
}

/**
 * Max level: the relic ruptures. Two crystals, a void aperture, orbiting shards.
 * Still cosmetics-only; same facing (+Z) and tickKeeperMesh hooks.
 */
function createMonsterKeeperMesh(opts: KeeperMeshOpts): THREE.Group {
  const app = opts.appearance ?? DEFAULT_APP;
  const hostile = !!opts.hostile;
  const seed = app.dnaSeed ?? 1;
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
  root.userData.isMonster = true;

  const tintHex =
    app.tint === 0xffffff ? (hostile ? 0xaa3344 : 0xff6b4a) : app.tint;
  const bodyColor = new THREE.Color(tintHex);
  bodyColor.offsetHSL((dna(seed, 1) - 0.5) * 0.05, 0.12, hostile ? -0.28 : -0.18);
  const plate = bodyColor.clone().offsetHSL(-0.02, 0.08, -0.12);
  const mawColor = new THREE.Color(0x1a0608);
  const eyeHue = new THREE.Color(hostile ? 0xff2200 : 0xffee66);
  eyeHue.offsetHSL((dna(seed, 3) - 0.5) * 0.12, 0.1, 0);

  const bodyMat = new THREE.MeshLambertMaterial({
    color: bodyColor,
    emissive: bodyColor.clone().multiplyScalar(0.45),
    emissiveIntensity: 0.55 + app.glow * 0.35,
  });
  mats.push(bodyMat);
  const plateMat = new THREE.MeshLambertMaterial({
    color: plate,
    emissive: plate.clone().multiplyScalar(0.2),
    emissiveIntensity: 0.3,
  });
  mats.push(plateMat);
  const mawMat = new THREE.MeshLambertMaterial({
    color: mawColor,
    emissive: new THREE.Color(0x440000),
    emissiveIntensity: 0.35,
  });
  mats.push(mawMat);

  root.scale.setScalar(1.65 + dna(seed, 40) * 0.1);

  // The relic's crystal, split in two, with a void aperture between the halves.
  const carapaceRx = 0.46;
  const carapaceRz = 0.42;
  const coreA = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), bodyMat);
  coreA.scale.set(1, 0.58, 1.05);
  coreA.position.set(-0.28, 0.14, 0.14);
  root.add(coreA);
  const coreB = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), plateMat);
  coreB.scale.set(1, 0.55, 0.95);
  coreB.position.set(0.32, 0.12, -0.3);
  root.add(coreB);

  const aperture = new THREE.Mesh(new THREE.CircleGeometry(0.15, 22), mawMat);
  aperture.rotation.x = -Math.PI / 2;
  aperture.position.set(0.04, 0.17, -0.02);
  root.add(aperture);
  const apertureRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 28), plateMat);
  apertureRing.rotation.x = Math.PI / 2;
  apertureRing.position.set(0.04, 0.17, -0.02);
  root.add(apertureRing);

  const fragment = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 3, 8), bodyMat);
  fragment.rotation.x = Math.PI / 2.3;
  fragment.rotation.z = 0.45;
  fragment.position.set(-0.02, 0.1, 0.32);
  root.add(fragment);

  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeHue });
  mats.push(eyeMat);
  const pupils = new THREE.MeshBasicMaterial({ color: 0x050308 });
  mats.push(pupils);
  const eyeSpots: Array<[number, number, number, number]> = [
    [-0.28, 0.3, 0.24, 0.05],
    [-0.38, 0.24, 0.1, 0.036],
    [-0.18, 0.24, 0.08, 0.036],
    [0.32, 0.24, -0.2, 0.034],
  ];
  for (const [ex, ey, ez, r] of eyeSpots) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), eyeMat);
    eye.position.set(ex, ey, ez);
    root.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.4, 6, 6), pupils);
    pupil.position.set(ex, ey + r * 0.08, ez + r * 0.45);
    root.add(pupil);
  }

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + dna(seed, 30 + i);
    const shard = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055 + dna(seed, 40 + i) * 0.03, 0),
      plateMat
    );
    shard.position.set(
      Math.cos(a) * (0.38 + dna(seed, 48 + i) * 0.08),
      0.16 + dna(seed, 55 + i) * 0.08,
      Math.sin(a) * 0.32
    );
    shard.rotation.set(dna(seed, 60 + i), a, 0);
    root.add(shard);
    anim.tentacles.push(shard);
  }

  const membraneMat = new THREE.MeshBasicMaterial({
    color: bodyColor,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mats.push(membraneMat);
  const sheets: Array<Array<[number, number]>> = [
    [[0, 0], [0.42, 0.06], [0.16, -0.34], [-0.08, -0.1]],
    [[0, 0], [-0.26, -0.04], [-0.08, -0.3], [0.1, -0.08]],
  ];
  sheets.forEach((pts, index) => {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, membraneMat);
    mesh.position.set(index === 0 ? -0.22 : 0.26, 0.14, index === 0 ? 0.02 : -0.22);
    mesh.rotation.y = index === 0 ? 0.35 : -0.9;
    root.add(mesh);
  });
  attachAccents(root, anim, app, bodyColor, carapaceRx, 0.1, mats);

  attachArchetypeSilhouette(
    root,
    anim,
    app.archetype,
    seed,
    bodyMat,
    carapaceRx,
    carapaceRz,
    0.12
  );

  return root;
}

/** Archetype changes the outline, not only the tint. */
function attachArchetypeSilhouette(
  root: THREE.Group,
  anim: KeeperAnim,
  archetype: KeeperArchetype,
  seed: number,
  bodyMat: THREE.Material,
  headRx: number,
  headRz: number,
  headY: number,
  headZ = 0
): void {
  if (archetype === "predator") {
    for (const side of [-1, 1] as const) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 4), bodyMat);
      fang.rotation.x = Math.PI / 2.3;
      fang.position.set(side * 0.08, headY, headZ + headRz * 0.95);
      root.add(fang);
    }
  } else if (archetype === "hunter") {
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, headRz * 1.6), bodyMat);
    sail.position.set(0, headY + 0.08, headZ - headRz * 0.15);
    root.add(sail);
  } else if (archetype === "warden") {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x7ec8ff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    anim.mats.push(mat);
    for (const side of [-1, 1] as const) {
      const plate = new THREE.Mesh(new THREE.CircleGeometry(headRx * 0.7, 6), mat);
      plate.rotation.y = side * Math.PI / 2;
      plate.position.set(side * (headRx + 0.08), headY, headZ);
      root.add(plate);
    }
  } else if (archetype === "anomaly") {
    const mat = new THREE.MeshBasicMaterial({ color: 0xd7a4ff });
    anim.mats.push(mat);
    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat);
      const a = (i / 3) * Math.PI * 2 + dna(seed, 55);
      orb.position.set(Math.cos(a) * (headRx + 0.16), headY + 0.12, headZ + Math.sin(a) * 0.12);
      root.add(orb);
      anim.tentacles.push(orb);
    }
  } else if (archetype === "berserk") {
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 4), bodyMat);
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * headRx * 0.7, headY + 0.12, headZ + Math.sin(a) * headRz * 0.35);
      root.add(spike);
    }
  }
}

function accentMat(color: number, opacity = 1): THREE.Material {
  if (opacity < 1) {
    return new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }
  return new THREE.MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
  });
}

/** Skill motifs on the body: crystals and ribbons, not flat planks. */
function attachAccents(
  root: THREE.Group,
  anim: KeeperAnim,
  app: KeeperMeshAppearance,
  color: THREE.Color,
  headRx: number,
  headY: number,
  mats: THREE.Material[],
  headZ = 0
): void {
  const bright = color.clone().lerp(new THREE.Color(0xffffff), 0.35);
  const r = Math.max(0.22, headRx);
  for (const accent of app.accents) {
    if (accent === "shield") {
      const mat = accentMat(bright.getHex(), 0.7);
      mats.push(mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, 0.018, 6, 24), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, headY, headZ);
      root.add(ring);
      anim.tentacles.push(ring);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), mat);
        gem.position.set(Math.sin(a) * r * 1.25, headY + 0.04, headZ + Math.cos(a) * r * 1.25);
        root.add(gem);
        anim.tentacles.push(gem);
      }
    } else if (accent === "gravity") {
      const mat = accentMat(0x9b59b6, 0.75);
      mats.push(mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.45, 0.012, 6, 24), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, headY, headZ);
      root.add(ring);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), mat);
        shard.position.set(Math.sin(a) * r * 1.15, headY + 0.08, headZ + Math.cos(a) * r * 0.4);
        root.add(shard);
        anim.tentacles.push(shard);
      }
    } else if (accent === "fury") {
      const mat = accentMat(0xff5533);
      mats.push(mat);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
        shard.scale.set(0.55, 0.9, 0.55);
        shard.position.set(Math.sin(a) * r * 0.7, headY + 0.16, headZ + Math.cos(a) * r * 0.7);
        root.add(shard);
        anim.tentacles.push(shard);
      }
    } else if (accent === "warp") {
      const mat = accentMat(0xb07cff, 0.65);
      mats.push(mat);
      for (const tilt of [-0.7, 0.7]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.85, 0.012, 6, 20), mat);
        ring.rotation.x = tilt;
        ring.position.set(0, headY + 0.06, headZ);
        root.add(ring);
        anim.tentacles.push(ring);
      }
    } else if (accent === "heal") {
      const mat = accentMat(0x5eead4, 0.8);
      mats.push(mat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.9, 0.014, 6, 20), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, headY + 0.02, headZ);
      root.add(ring);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), mat);
        gem.position.set(Math.sin(a) * r * 0.55, headY + 0.14, headZ + Math.cos(a) * r * 0.55);
        root.add(gem);
        anim.tentacles.push(gem);
      }
    } else if (accent === "beam") {
      const mat = accentMat(bright.getHex());
      mats.push(mat);
      const lance = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mat);
      lance.scale.set(0.4, 0.35, 1.8);
      lance.position.set(0, headY + 0.04, headZ + r * 0.85);
      root.add(lance);
    } else if (accent === "haste") {
      const mat = accentMat(0xf1c40f);
      mats.push(mat);
      for (const side of [-1, 1] as const) {
        const ribbon = new THREE.Group();
        ribbon.position.set(side * (r * 0.55), headY + 0.04, headZ - 0.08);
        for (let i = 0; i < 3; i++) {
          const bit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.1), mat);
          bit.position.set(side * i * 0.03, 0, -i * 0.09);
          bit.rotation.y = side * i * 0.25;
          ribbon.add(bit);
        }
        root.add(ribbon);
        anim.tentacles.push(ribbon);
      }
    }
  }
}

/**
 * Wag tail from movement speed; tentacles sway slower.
 * `attackLean` (0–1) pulls body tentacles / tail into a forward strike pose.
 * Cyst-specific: adds bobbing and core pulsation when moving.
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
  
  // Cyst bobbing animation (gentle up/down when moving)
  const isCyst = root.userData.isCyst === true;
  if (isCyst) {
    // Breathing animation (always active, even when still)
    const breathePhase = spin * 1.2;
    const breatheAmount = 0.02 + Math.sin(breathePhase) * 0.01;
    
    // Apply breathing to shells marked with isBreathing
    root.traverse((obj) => {
      if (obj.userData.isBreathing && obj.scale) {
        const baseScale = obj.userData.baseScale || obj.scale.x;
        if (!obj.userData.baseScale) obj.userData.baseScale = baseScale;
        const newScale = baseScale * (1 + breatheAmount);
        obj.scale.set(newScale, newScale * 0.92, newScale);
      }
    });
    
    // Bobbing when moving
    if (moving > 0.1) {
      const bobPhase = spin * 3.5;
      const bobAmount = moving * 0.015;
      root.position.y = Math.sin(bobPhase) * bobAmount;
      
      // Gentle tilt in movement direction
      const tiltPhase = spin * 2.8;
      root.rotation.z = Math.sin(tiltPhase) * moving * 0.03;
    }
  }
  
  anim.tail.forEach((seg, i) => {
    const phase = spin * rate - i * 0.62;
    const t = i / Math.max(1, anim.tail.length - 1);
    // Strike: tip swings toward +Z (head) side with a rising arc.
    const leanYaw = lean * (0.15 - t * 0.55);
    const leanPitch = lean * (0.35 + t * 0.55);
    seg.rotation.y = Math.sin(phase) * amp * (0.35 + i * 0.12) + leanYaw;
    seg.rotation.x =
      Math.cos(phase * 0.8) * amp * 0.22 - leanPitch;
    
    // Cyst shells: additional sway when moving
    if (isCyst && moving > 0.1) {
      const shellPhase = spin * 4.2 + i * 0.8;
      seg.rotation.y += Math.sin(shellPhase) * moving * 0.04;
      seg.rotation.x += Math.cos(shellPhase * 0.7) * moving * 0.02;
    }
  });
  
  anim.tentacles.forEach((t, i) => {
    const phase = spin * (0.9 + i * 0.05) + i;
    if (t.userData.baseRotY == null) {
      t.userData.baseRotY = t.rotation.y;
      t.userData.baseRotZ = t.rotation.z;
      t.userData.baseRotX = t.rotation.x;
    }
    
    // Micro-movements even when still (for cyst)
    const microMove = isCyst ? 0.03 : 0;
    const idlePhase = spin * 0.5 + i * 0.3;
    
    const swayY = Math.sin(phase) * (0.18 + moving * 0.12 + microMove) * (1 - lean * 0.4);
    const swayZ = Math.cos(phase * 0.7) * (0.12 + microMove * 0.5) * (1 - lean * 0.35);
    // Reach forward (+ local lean on X) and flare outward on Z.
    const flare = lean * (0.45 + (i % 3) * 0.12);
    t.rotation.y = (t.userData.baseRotY as number) + swayY + Math.sin(idlePhase) * microMove;
    t.rotation.z = (t.userData.baseRotZ as number) + swayZ + flare * (i % 2 === 0 ? 1 : -1);
    t.rotation.x =
      (t.userData.baseRotX as number) - lean * (0.55 + (i % 4) * 0.08) + Math.cos(idlePhase) * microMove;
    
    // Cyst core: pulsate scale when moving
    if (isCyst && moving > 0.1 && t.userData.isCore) {
      const pulsePhase = spin * 5.0;
      const pulseScale = 1 + Math.sin(pulsePhase) * moving * 0.08;
      t.scale.setScalar(pulseScale);
    }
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
