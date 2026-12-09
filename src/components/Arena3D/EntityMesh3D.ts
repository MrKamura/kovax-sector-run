import * as THREE from "three";
import type { FrameBillboard, FrameKeeperAppearance } from "./ArenaFrameState";
import { phaserRotationToYaw, setObjectPhaserPos } from "./coords";
import {
  createBlackHoleMesh,
  styleForBlackHoleTextureKey,
  tickBlackHoleMesh,
} from "./createBlackHoleMesh";
import {
  createKeeperMesh,
  disposeKeeperMesh,
  keeperAppearanceKey,
  tickKeeperMesh,
  type KeeperMeshAppearance,
} from "./createKeeperMesh";
import {
  disposeEnemyMesh,
  tickEnemyMesh,
} from "./createEnemyMesh";
import {
  createPickupMesh,
  styleForPickupTextureKey,
  tickPickupMesh,
} from "./createPickupMesh";
import {
  asteroidUrlForTextureKey,
  cloneModel,
  loadModelTemplate,
  monsterUrlForTextureKey,
  proceduralEnemyUrlForTextureKey,
} from "./modelCache";
import {
  getCachedTexture,
  makeFrameTexture,
  preloadTexture,
} from "./textureCache";

export type EntityKind = FrameBillboard["kind"];

const BASE = 48;

function mat(
  opts: Partial<THREE.MeshStandardMaterialParameters> = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.68,
    metalness: 0.18,
    transparent: true,
    depthWrite: true,
    ...opts,
  });
}

function addEdges(mesh: THREE.Mesh, root: THREE.Group, parts: THREE.Object3D[]): void {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, 25),
    new THREE.LineBasicMaterial({
      color: 0x0a0c12,
      transparent: true,
      opacity: 0.55,
    })
  );
  edges.position.copy(mesh.position);
  edges.rotation.copy(mesh.rotation);
  edges.scale.copy(mesh.scale);
  root.add(edges);
  parts.push(edges);
}

/**
 * Volumetric entities from current 2D assets (texture on decks / accents).
 * Hulls sit on the XZ plane so the tilted camera reads real depth.
 */
export class EntityMesh3D {
  readonly root: THREE.Group;
  private kind: EntityKind | null = null;
  private parts: THREE.Object3D[] = [];
  private texturedMats: THREE.MeshStandardMaterial[] = [];
  private tintMats: THREE.MeshStandardMaterial[] = [];
  private currentKey = "";
  private currentFrame = -1;
  private spin = Math.random() * Math.PI * 2;
  private aspect = 1;
  private deckMesh: THREE.Mesh | null = null;
  private asteroidUrl = "";
  private glbRoot: THREE.Object3D | null = null;
  private blackHoleRoot: THREE.Object3D | null = null;
  private blackHoleStyleKey = "";
  private blackHoleTint = 0xffffff;
  private pickupRoot: THREE.Object3D | null = null;
  private pickupStyleKey = "";
  private keeperRoot: THREE.Object3D | null = null;
  private keeperStyleKey = "";
  private keeperAppearance: KeeperMeshAppearance | null = null;
  private lastPoseX = Number.NaN;
  private lastPoseY = Number.NaN;
  private moveSpeed = 0;
  private enemyUrl = "";
  private enemyRoot: THREE.Object3D | null = null;
  private lastOpacity = -1;
  private lastTint = -1;

  constructor() {
    this.root = new THREE.Group();
  }

  get entityKind(): EntityKind | null {
    return this.kind;
  }

  setKind(kind: EntityKind): void {
    if (this.kind === kind && this.parts.length) return;
    this.clearParts();
    this.kind = kind;
    this.currentKey = "";
    this.currentFrame = -1;
    this.deckMesh = null;
    this.asteroidUrl = "";
    this.glbRoot = null;
    this.blackHoleRoot = null;
    this.blackHoleStyleKey = "";
    this.blackHoleTint = 0xffffff;
    this.pickupRoot = null;
    this.pickupStyleKey = "";
    this.keeperRoot = null;
    this.keeperStyleKey = "";
    this.keeperAppearance = null;
    this.enemyUrl = "";
    this.enemyRoot = null;
    this.lastOpacity = -1;
    this.lastTint = -1;
    this.lastPoseX = Number.NaN;
    this.lastPoseY = Number.NaN;
    this.moveSpeed = 0;

    switch (kind) {
      case "player":
      case "remote":
        this.remountKeeperFromState();
        break;
      case "enemy":
        this.buildEnemyPlaceholder();
        break;
      case "asteroid":
        this.buildAsteroid();
        break;
      case "pickup":
        this.buildPickup();
        break;
      case "projectile":
        this.buildProjectile();
        break;
      case "blackHole":
        this.buildBlackHole();
        break;
      case "addon":
        this.buildAddon();
        break;
      default:
        this.remountKeeperFromState();
    }
  }

  /** Always show a procedural body immediately; GLB upgrades when ready. */
  private buildEnemyPlaceholder(): void {
    const fallback = proceduralEnemyUrlForTextureKey("enemy_placeholder");
    this.enemyUrl = fallback;
    const proc = cloneModel(fallback, { tumble: false });
    if (!proc) return;
    proc.userData.fromEnemy = true;
    this.root.add(proc);
    this.parts.push(proc);
    this.enemyRoot = proc;
  }

  private attachEnemyModel(url: string): void {
    if (this.enemyUrl === url && this.enemyRoot) return;
    this.enemyUrl = url;

    const mount = (clone: THREE.Object3D, sharedGeo: boolean) => {
      this.stripEnemyParts();
      if (sharedGeo) clone.userData.fromGlb = true;
      else clone.userData.fromEnemy = true;
      this.root.add(clone);
      this.parts.push(clone);
      this.enemyRoot = clone;
      if (sharedGeo) this.glbRoot = clone;
    };

    const ready = cloneModel(url, { tumble: false });
    if (ready) {
      // Procedural templates share geo/mats — never dispose on remount.
      mount(ready, true);
      return;
    }
    void loadModelTemplate(url).then((tpl) => {
      if (this.kind !== "enemy" || this.enemyUrl !== url) return;
      if (!tpl) {
        const fallback = proceduralEnemyUrlForTextureKey(this.currentKey || url);
        this.enemyUrl = fallback;
        const proc = cloneModel(fallback, { tumble: false });
        if (proc) mount(proc, true);
        return;
      }
      const clone = cloneModel(url, { tumble: false });
      if (clone) mount(clone, true);
    });
  }

  private stripEnemyParts(): void {
    const kept: THREE.Object3D[] = [];
    for (const p of this.parts) {
      if (p.userData?.fromEnemy || p.userData?.fromGlb) {
        this.root.remove(p);
        // Only dispose procedural enemy meshes (GLB shares template geo/mats).
        if (p.userData?.fromEnemy) disposeEnemyMesh(p);
        continue;
      }
      kept.push(p);
    }
    this.parts = kept;
    this.enemyRoot = null;
    this.glbRoot = null;
  }

  private addMesh(
    geo: THREE.BufferGeometry,
    material: THREE.MeshStandardMaterial,
    opts?: { textured?: boolean; tint?: boolean; edges?: boolean }
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, material);
    this.root.add(mesh);
    this.parts.push(mesh);
    if (opts?.textured) this.texturedMats.push(material);
    if (opts?.tint) this.tintMats.push(material);
    if (opts?.edges !== false) addEdges(mesh, this.root, this.parts);
    return mesh;
  }

  private defaultKeeperAppearance(): KeeperMeshAppearance {
    const hostile = this.kind === "enemy";
    return {
      sizeTier: 1,
      tint: hostile ? 0xaa5544 : 0xffffff,
      glow: hostile ? 0.1 : 0.15,
      archetype: "base",
      accents: [],
      dnaSeed: hostile ? 7 : 1,
    };
  }

  setAppearance(appearance: FrameKeeperAppearance | null | undefined): void {
    if (this.kind !== "player" && this.kind !== "remote") {
      return;
    }
    if (!appearance) {
      this.keeperAppearance = this.defaultKeeperAppearance();
    } else {
      this.keeperAppearance = {
        sizeTier: appearance.sizeTier,
        tint: appearance.tint,
        glow: appearance.glow,
        archetype: appearance.archetype,
        accents: appearance.accents ?? [],
        dnaSeed: appearance.dnaSeed ?? 0,
      };
    }
    this.remountKeeperFromState();
  }

  private remountKeeperFromState(): void {
    const app = this.keeperAppearance ?? this.defaultKeeperAppearance();
    const hostile = this.kind === "enemy";
    const styleKey = `${hostile ? "h" : "p"}|${keeperAppearanceKey(app)}`;
    if (this.keeperStyleKey === styleKey && this.keeperRoot) return;
    this.keeperStyleKey = styleKey;
    if (this.keeperRoot) {
      this.root.remove(this.keeperRoot);
      this.parts = this.parts.filter((p) => p !== this.keeperRoot);
      disposeKeeperMesh(this.keeperRoot);
      this.keeperRoot = null;
    }
    const keeper = createKeeperMesh({ appearance: app, hostile });
    keeper.userData.fromKeeper = true;
    this.root.add(keeper);
    this.parts.push(keeper);
    this.keeperRoot = keeper;
  }

  /** Placeholder until Kenney GLB loads via setTexture(). */
  private buildAsteroid(): void {
    // Intentionally empty — real mesh comes from modelCache (meteor_*.glb / rock.glb).
  }

  private attachAsteroidGlb(url: string): void {
    if (this.asteroidUrl === url && this.glbRoot) return;
    this.asteroidUrl = url;

    const mount = (clone: THREE.Object3D) => {
      this.stripGlbParts();
      clone.userData.fromGlb = true;
      this.root.add(clone);
      this.parts.push(clone);
      this.glbRoot = clone;
    };

    const ready = cloneModel(url);
    if (ready) {
      mount(ready);
      return;
    }
    void loadModelTemplate(url).then(() => {
      if (this.kind !== "asteroid" || this.asteroidUrl !== url) return;
      const clone = cloneModel(url);
      if (clone) mount(clone);
    });
  }

  private stripGlbParts(): void {
    const kept: THREE.Object3D[] = [];
    for (const p of this.parts) {
      if (p.userData?.fromGlb) {
        this.root.remove(p);
        continue;
      }
      kept.push(p);
    }
    this.parts = kept;
    this.glbRoot = null;
  }

  private buildPickup(): void {
    this.remountPickupFromState();
  }

  private remountPickupFromState(): void {
    const { style, kind } = styleForPickupTextureKey(
      this.currentKey || undefined
    );
    const styleKey = `${kind}|${this.currentKey || "default"}`;
    this.mountPickup(style, kind, styleKey);
  }

  private mountPickup(
    style: ReturnType<typeof styleForPickupTextureKey>["style"],
    kind: "energy" | "tokens",
    styleKey: string
  ): void {
    if (this.pickupStyleKey === styleKey && this.pickupRoot) return;
    this.pickupStyleKey = styleKey;
    if (this.pickupRoot) {
      this.root.remove(this.pickupRoot);
      this.parts = this.parts.filter((p) => p !== this.pickupRoot);
      this.pickupRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of mats) m?.dispose();
      });
      this.pickupRoot = null;
    }
    const pickup = createPickupMesh(style, kind);
    pickup.userData.fromPickup = true;
    this.root.add(pickup);
    this.parts.push(pickup);
    this.pickupRoot = pickup;
  }

  private buildProjectile(): void {
    const bolt = mat({
      color: 0x88ccff,
      roughness: 0.25,
      metalness: 0.5,
      emissive: 0x2277ff,
      emissiveIntensity: 0.8,
      transparent: false,
    });
    const mesh = this.addMesh(
      new THREE.CylinderGeometry(0.1, 0.16, 1.2, 8),
      bolt,
      { textured: true, tint: true, edges: false }
    );
    mesh.rotation.x = Math.PI / 2;
  }

  private buildBlackHole(): void {
    this.remountBlackHoleFromState();
  }

  private remountBlackHoleFromState(): void {
    const style = styleForBlackHoleTextureKey(
      this.currentKey || undefined,
      this.blackHoleTint
    );
    const styleKey = `${this.currentKey || "default"}|${(
      this.blackHoleTint & 0xffffff
    ).toString(16)}`;
    this.mountBlackHole(style, styleKey);
  }

  private mountBlackHole(
    style: ReturnType<typeof styleForBlackHoleTextureKey>,
    styleKey: string
  ): void {
    if (this.blackHoleStyleKey === styleKey && this.blackHoleRoot) return;
    this.blackHoleStyleKey = styleKey;
    if (this.blackHoleRoot) {
      this.root.remove(this.blackHoleRoot);
      this.parts = this.parts.filter((p) => p !== this.blackHoleRoot);
      this.blackHoleRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const m of mats) m?.dispose();
      });
      this.blackHoleRoot = null;
    }
    const bh = createBlackHoleMesh(style);
    bh.userData.fromBlackHole = true;
    this.root.add(bh);
    this.parts.push(bh);
    this.blackHoleRoot = bh;
  }

  private buildAddon(): void {
    const ring = mat({
      roughness: 0.45,
      metalness: 0.5,
      transparent: true,
      opacity: 0.85,
    });
    const t = this.addMesh(new THREE.TorusGeometry(0.75, 0.07, 8, 28), ring, {
      textured: true,
      tint: true,
      edges: false,
    });
    t.rotation.x = Math.PI / 2;
  }

  setTexture(key: string, frame = 0): void {
    if (!this.kind) return;

    if (this.kind === "player" || this.kind === "remote") {
      // Procedural keeper — no 2D deck texture.
      this.currentKey = key;
      this.currentFrame = frame;
      return;
    }

    if (this.kind === "enemy") {
      this.attachEnemyModel(monsterUrlForTextureKey(key));
      this.currentKey = key;
      this.currentFrame = frame;
      return;
    }

    if (this.kind === "asteroid") {
      this.attachAsteroidGlb(asteroidUrlForTextureKey(key));
      this.currentKey = key;
      this.currentFrame = frame;
      return;
    }

    if (this.kind === "blackHole") {
      if (this.currentKey === key && this.currentFrame === frame && this.blackHoleRoot)
        return;
      this.currentKey = key;
      this.currentFrame = frame;
      this.remountBlackHoleFromState();
      return;
    }

    if (this.kind === "pickup") {
      if (this.currentKey === key && this.currentFrame === frame && this.pickupRoot)
        return;
      this.currentKey = key;
      this.currentFrame = frame;
      this.remountPickupFromState();
      return;
    }

    if (this.currentKey === key && this.currentFrame === frame) return;
    this.currentKey = key;
    this.currentFrame = frame;

    const apply = () => {
      const entry = getCachedTexture(key);
      if (!entry) return;
      const tex = makeFrameTexture(key, frame) ?? entry.texture;
      tex.colorSpace = THREE.SRGBColorSpace;
      const fw = entry.frameWidth ?? entry.imageWidth;
      const fh = entry.frameHeight ?? entry.imageHeight;
      this.aspect = fw / Math.max(1, fh);

      for (const m of this.texturedMats) {
        if (m.map && m.map !== entry.texture && m.map !== tex) {
          try {
            m.map.dispose();
          } catch {
            /* ignore */
          }
        }
        m.map = tex;
        m.needsUpdate = true;
      }

      if (this.deckMesh) {
        this.deckMesh.scale.set(Math.max(0.8, this.aspect), 1, 1);
      }
    };

    if (getCachedTexture(key)) apply();
    else {
      void preloadTexture(key).then(() => {
        if (this.currentKey === key) apply();
      });
    }
  }

  setPhaserPose(
    x: number,
    y: number,
    rotation: number,
    scale: number,
    _height = 28,
    detailTick = true,
    attackLean = 0
  ): void {
    const isKeeper = this.kind === "player" || this.kind === "remote";
    const isEnemy = this.kind === "enemy";
    const s =
      Math.max(0.05, scale) *
      BASE *
      (this.kind === "asteroid"
        ? 1.35
        : this.kind === "blackHole"
          ? 0.95
          : this.kind === "pickup"
            ? 0.85
            : isEnemy
              ? 1.6
              : isKeeper
                ? 1.55
                : 1);
    let lift = 12;
    if (this.kind === "asteroid") lift = 22;
    else if (this.kind === "pickup") lift = 28;
    else if (this.kind === "blackHole") lift = 18;
    else if (this.kind === "projectile") lift = 18;
    else if (isEnemy) lift = 8;
    else if (isKeeper) lift = 14;
    else lift = 16;

    setObjectPhaserPos(this.root, x, y, lift);
    if (Number.isFinite(this.lastPoseX)) {
      const dx = x - this.lastPoseX;
      const dy = y - this.lastPoseY;
      this.moveSpeed = Math.hypot(dx, dy);
    }
    this.lastPoseX = x;
    this.lastPoseY = y;
    this.root.scale.setScalar(s);
    this.spin += 0.02;

    if (this.kind === "asteroid") {
      // Slow continuous yaw only (stable every frame — no alt-frame jitter).
      this.root.rotation.y = this.spin * 0.35;
      this.root.rotation.x = Math.sin(this.spin * 0.4) * 0.08;
      this.root.rotation.z = Math.cos(this.spin * 0.3) * 0.06;
      return;
    }

    this.root.rotation.y = phaserRotationToYaw(rotation);

    if (this.kind === "pickup") {
      this.root.rotation.y = this.spin * 0.9;
      this.root.rotation.x = -0.2;
      this.root.position.y = lift + Math.sin(this.spin * 2.2) * 8;
      if (detailTick && this.pickupRoot) tickPickupMesh(this.pickupRoot, this.spin);
    } else if (this.kind === "blackHole") {
      this.root.rotation.y = 0;
      this.root.rotation.x = -0.35;
      if (detailTick && this.blackHoleRoot)
        tickBlackHoleMesh(this.blackHoleRoot, this.spin);
    } else if (isEnemy) {
      this.root.rotation.x = -0.1;
      this.root.position.y = lift + Math.sin(this.spin * 2) * 2;
      if (detailTick && this.enemyRoot) tickEnemyMesh(this.enemyRoot, this.spin);
    } else if (isKeeper) {
      // Keeper sprites already include a +π/2 skin offset, and this mesh's
      // head is +Z. Extra −π/2 aligns the tail with travel (0° = +X).
      this.root.rotation.y = phaserRotationToYaw(rotation) - Math.PI / 2;
      this.root.rotation.x = -0.12;
      this.root.position.y = lift + Math.sin(this.spin * 1.8) * 2;
      if (this.keeperRoot) {
        // Approximate deltaTime (60 FPS)
        const deltaTime = 1 / 60;
        tickKeeperMesh(this.keeperRoot, this.spin, this.moveSpeed, attackLean, deltaTime);
      }
    }
  }

  setTint(tint: number): void {
    const hex = tint & 0xffffff;
    if (this.kind === "asteroid" || this.kind === "pickup" || this.kind === "enemy")
      return;
    if (this.kind === "blackHole") {
      if (this.lastTint === hex && this.blackHoleRoot) return;
      this.lastTint = hex;
      this.blackHoleTint = hex || 0xffffff;
      this.remountBlackHoleFromState();
      return;
    }
    if (this.kind === "player" || this.kind === "remote") {
      // Appearance path owns tint; ignore flat setTint to avoid remount thrash.
      return;
    }
    if (this.lastTint === hex) return;
    this.lastTint = hex;
    for (const m of this.texturedMats) {
      m.color.setHex(hex === 0 ? 0xffffff : hex);
    }
  }

  setOpacity(opacity: number): void {
    const o = Math.max(0, Math.min(1, opacity));
    if (o === this.lastOpacity) return;
    this.lastOpacity = o;
    for (const m of this.texturedMats) {
      m.opacity = o;
      m.transparent = o < 1 || !!m.map;
    }
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  private clearParts(): void {
    for (const p of this.parts) {
      this.root.remove(p);
      if (p.userData?.fromGlb) continue; // shared geo/mats from GLTF templates
      if (
        p.userData?.fromBlackHole ||
        p.userData?.fromPickup ||
        p.userData?.fromKeeper ||
        p.userData?.fromEnemy
      ) {
        if (p.userData?.fromKeeper) disposeKeeperMesh(p);
        else if (p.userData?.fromEnemy) disposeEnemyMesh(p);
        else {
          p.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];
            for (const m of mats) m?.dispose();
          });
        }
        continue;
      }
      if (p instanceof THREE.Mesh) p.geometry.dispose();
      if (p instanceof THREE.LineSegments) {
        p.geometry.dispose();
        (p.material as THREE.Material).dispose();
      }
    }
    this.parts = [];
    this.glbRoot = null;
    this.asteroidUrl = "";
    this.blackHoleRoot = null;
    this.blackHoleStyleKey = "";
    this.blackHoleTint = 0xffffff;
    this.pickupRoot = null;
    this.pickupStyleKey = "";
    this.keeperRoot = null;
    this.keeperStyleKey = "";
    this.keeperAppearance = null;
    this.enemyUrl = "";
    this.enemyRoot = null;
    const disposed = new Set<THREE.Material>();
    for (const m of [...this.texturedMats, ...this.tintMats]) {
      if (disposed.has(m)) continue;
      disposed.add(m);
      m.dispose();
    }
    this.texturedMats = [];
    this.tintMats = [];
  }

  dispose(): void {
    this.clearParts();
  }
}
