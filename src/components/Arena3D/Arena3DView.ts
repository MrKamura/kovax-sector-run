import * as THREE from "three";
import type { ArenaFrameState, FrameWhip } from "./ArenaFrameState";
import { createEmptyFrameState } from "./ArenaFrameState";
import { EntityMesh3D } from "./EntityMesh3D";
import { createStarfield } from "./createStarfield";
import { phaserToThree, setObjectPhaserPos } from "./coords";
import {
  disposeModelCache,
  preloadAsteroidModels,
  preloadMonsterModels,
} from "./modelCache";
import {
  createSafeZoneMesh,
  disposeSafeZoneMesh,
  setSafeZoneMeshColor,
  tickSafeZoneMesh,
} from "./createSafeZoneMesh";
import { disposeTextureCache, preloadKnownAssets } from "./textureCache";
import { inViewRect, viewRectAround } from "./viewBounds";
import {
  createGravityVortex,
  createSkillAura,
  disposeAuraObject,
  tickGravityVortex,
  tickSkillAura,
} from "./skillAuraMesh";
import { WORLD_HEIGHT, WORLD_WIDTH } from "../PhaserArena/constants";

/** High + mild tilt keeps the playable map filling the screen (avoids “map off-screen”). */
const CAMERA_HEIGHT = 900;
const CAMERA_TILT_OFFSET = 140;
const CAMERA_LOOK_AHEAD = 30;
const FOLLOW_LERP = 0.16;
/** Nudge look-at toward world center when near edges. */
const CAM_CENTER_BIAS = 0.22;
/** Base plane for edges LineSegments — scaled to live sector size. */
const EDGES_BASE_W = WORLD_WIDTH;
const EDGES_BASE_H = WORLD_HEIGHT;

type PooledEntity = {
  entity: EntityMesh3D;
  used: boolean;
  id: string;
};

type PooledRing = {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  used: boolean;
};

type PooledSafeZone = {
  root: THREE.Object3D;
  used: boolean;
};

type PooledBeam = {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  used: boolean;
};

type PooledWhip = {
  mesh: THREE.Mesh;
  material: THREE.MeshLambertMaterial;
  used: boolean;
};

/**
 * Imperative Three.js arena view (top-down tilt). Consumes ArenaFrameState only.
 * Entities are volumetric meshes textured from the existing 2D PNG assets.
 */
export class Arena3DView {
  readonly canvas: HTMLCanvasElement;
  private parent: HTMLElement;
  private overlay: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private starfieldDispose: (() => void) | null = null;
  private starfieldUpdate: ((focusX: number, focusZ: number) => void) | null = null;
  private floor: THREE.Mesh | null = null;
  private underlay: THREE.Mesh | null = null;
  private raf = 0;
  private running = false;
  private paused = false;
  private frame: ArenaFrameState = createEmptyFrameState(
    WORLD_WIDTH / 2,
    WORLD_HEIGHT / 2
  );
  private camTarget = { x: WORLD_WIDTH / 2, z: WORLD_HEIGHT / 2 };
  private camSnapped = false;
  private mapWidth = WORLD_WIDTH;
  private mapHeight = WORLD_HEIGHT;
  private edges: THREE.LineSegments | null = null;
  private entities: PooledEntity[] = [];
  private entityById = new Map<string, PooledEntity>();
  private rings: PooledRing[] = [];
  private safeZones: PooledSafeZone[] = [];
  private beams: PooledBeam[] = [];
  private whips: PooledWhip[] = [];
  private skillAura: THREE.Group | null = null;
  private skillAuraId = "";
  private vortices: { root: THREE.Group; used: boolean }[] = [];
  private labelEls = new Map<string, HTMLDivElement>();
  private hpEls = new Map<string, HTMLDivElement>();
  private proj = new THREE.Vector3();
  private animT = 0;
  private hudTick = 0;
  private lastHudSeq = -1;
  private animFrame = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(parent: HTMLElement) {
    this.parent = parent;
    this.canvas = document.createElement("canvas");
    this.canvas.style.position = "absolute";
    this.canvas.style.inset = "0";
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
    this.canvas.style.pointerEvents = "none";
    this.canvas.style.zIndex = "1";
    parent.appendChild(this.canvas);

    this.overlay = document.createElement("div");
    this.overlay.style.cssText =
      "position:absolute;inset:0;pointer-events:none;z-index:2;overflow:hidden;";
    parent.appendChild(this.overlay);

    const w = parent.clientWidth || window.innerWidth;
    const h = parent.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      // MSAA is expensive on fill-rate heavy arenas; soft look comes from fog/emissives.
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
      depth: true,
    });
    // Cap DPR at 1 — biggest remaining fill-rate win on retina / large canvases.
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.setClearColor(0x07090f, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    // Fog forced a full-screen blend every frame; solid clear is cheaper.

    this.camera = new THREE.PerspectiveCamera(50, w / Math.max(1, h), 10, 8000);
    this.placeCamera(this.camTarget.x, this.camTarget.z);

    // One key + hemi/ambient — MeshStandard on dozens of GLBs is costly with many lights.
    const hemi = new THREE.HemisphereLight(0xe8f0ff, 0x1a1020, 1.05);
    const ambient = new THREE.AmbientLight(0x99aacc, 0.55);
    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(320, 640, 220);
    this.scene.add(hemi, ambient, key);

    const starfield = createStarfield(this.scene);
    this.floor = starfield.floor;
    this.underlay = starfield.underlay;
    this.starfieldUpdate = starfield.update;
    this.starfieldDispose = starfield.dispose;

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(
        new THREE.PlaneGeometry(EDGES_BASE_W, EDGES_BASE_H)
      ),
      new THREE.LineBasicMaterial({
        color: 0x3a4a66,
        transparent: true,
        opacity: 0.5,
      })
    );
    edges.rotation.x = Math.PI / 2;
    edges.position.set(EDGES_BASE_W / 2, 0.5, EDGES_BASE_H / 2);
    this.scene.add(edges);
    this.edges = edges;

    preloadKnownAssets();
    preloadAsteroidModels();
    preloadMonsterModels();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(parent);
  }

  private camEdgeMarginX(): number {
    return Math.min(520, this.mapWidth * 0.28);
  }

  private camEdgeMarginZ(): number {
    return Math.min(420, this.mapHeight * 0.28);
  }

  private applyMapBounds(mapWidth: number, mapHeight: number): void {
    const w = Math.max(1, mapWidth);
    const h = Math.max(1, mapHeight);
    if (w === this.mapWidth && h === this.mapHeight) return;
    this.mapWidth = w;
    this.mapHeight = h;
    if (this.edges) {
      // PlaneGeometry is XY before rot; scale.y → world Z after +π/2.
      this.edges.scale.set(w / EDGES_BASE_W, h / EDGES_BASE_H, 1);
      this.edges.position.set(w / 2, 0.5, h / 2);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      if (this.paused) return;
      this.animT += 0.02;
      this.syncFromFrame();
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(tick);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  pushFrame(frame: ArenaFrameState): void {
    this.frame = frame;
  }

  /** Last WebGL draw stats (after the most recent `render`). */
  getRenderStats(): { triangles: number; drawCalls: number } {
    const info = this.renderer.info.render;
    return {
      triangles: info.triangles ?? 0,
      drawCalls: info.calls ?? 0,
    };
  }

  private clampFocus(x: number, z: number): { x: number; z: number } {
    const mx = this.camEdgeMarginX();
    const mz = this.camEdgeMarginZ();
    return {
      x: Math.min(this.mapWidth - mx, Math.max(mx, x)),
      z: Math.min(this.mapHeight - mz, Math.max(mz, z)),
    };
  }

  private placeCamera(focusX: number, focusZ: number): void {
    const focus = this.clampFocus(focusX, focusZ);
    const cx = this.mapWidth / 2;
    const cz = this.mapHeight / 2;
    const lookX = focus.x + (cx - focus.x) * CAM_CENTER_BIAS;
    const lookZ =
      focus.z + (cz - focus.z) * CAM_CENTER_BIAS - CAMERA_LOOK_AHEAD;
    this.camera.position.set(
      lookX,
      CAMERA_HEIGHT,
      lookZ + CAMERA_TILT_OFFSET + CAMERA_LOOK_AHEAD
    );
    this.camera.lookAt(lookX, 0, lookZ);
    // Floor pad follows the camera (no void). Stars stay in world space.
    if (this.floor) {
      this.floor.position.x = lookX;
      this.floor.position.z = lookZ;
    }
    if (this.underlay) {
      this.underlay.position.x = lookX;
      this.underlay.position.z = lookZ;
    }
    this.starfieldUpdate?.(lookX, lookZ);
  }

  private syncFromFrame(): void {
    const f = this.frame;
    this.applyMapBounds(f.mapWidth ?? WORLD_WIDTH, f.mapHeight ?? WORLD_HEIGHT);
    const target = this.clampFocus(f.focusX, f.focusY);
    if (!this.camSnapped) {
      this.camTarget.x = target.x;
      this.camTarget.z = target.z;
      this.camSnapped = true;
    } else {
      this.camTarget.x += (target.x - this.camTarget.x) * FOLLOW_LERP;
      this.camTarget.z += (target.z - this.camTarget.z) * FOLLOW_LERP;
    }
    this.placeCamera(this.camTarget.x, this.camTarget.z);

    for (const e of this.entities) e.used = false;
    for (const r of this.rings) r.used = false;
    for (const s of this.safeZones) s.used = false;
    for (const b of this.beams) b.used = false;
    for (const v of this.vortices) v.used = false;
    for (const w of this.whips) w.used = false;

    this.animFrame++;
    const animateDetail = this.animFrame % 2 === 0;
    const focusX = f.focusX;
    const focusY = f.focusY;
    // Safety net — buildArenaFrame already streams by viewRect.
    const view = viewRectAround(focusX, focusY);
    const asteroidView = viewRectAround(focusX, focusY, {
      halfW: 900,
      halfH: 740,
    });

    for (const bb of f.billboards) {
      const isLocal = bb.kind === "player";
      if (
        !isLocal &&
        !inViewRect(
          bb.x,
          bb.y,
          bb.kind === "asteroid" ? asteroidView : view
        )
      ) {
        continue;
      }
      const slot = this.acquireEntityById(bb.id, bb.kind);
      slot.entity.setKind(bb.kind);
      if (bb.kind === "player" || bb.kind === "remote") {
        slot.entity.setAppearance(bb.appearance);
      }
      slot.entity.setTexture(bb.textureKey, bb.frame ?? 0);
      // Root bob/spin every frame (no jitter); detailTick only for nested mesh FX.
      slot.entity.setPhaserPose(
        bb.x,
        bb.y,
        bb.rotation,
        bb.scale,
        bb.height ?? 28,
        animateDetail || isLocal,
        bb.attackLean ?? 0
      );
      slot.entity.setTint(bb.tint ?? 0xffffff);
      slot.entity.setOpacity(bb.opacity ?? 1);
      slot.entity.setVisible(true);
      slot.used = true;
    }

    for (const ring of f.rings) {
      const near = inViewRect(ring.x, ring.y, view, ring.radius);
      if (ring.kind === "safeZone") {
        const slot = this.acquireSafeZone();
        const rad = Math.max(8, ring.radius);
        slot.root.scale.setScalar(rad);
        setObjectPhaserPos(slot.root, ring.x, ring.y, 0);
        setSafeZoneMeshColor(slot.root, ring.color & 0xffffff);
        if (animateDetail && near) tickSafeZoneMesh(slot.root, this.animT);
        slot.root.visible = true;
        slot.used = true;
        continue;
      }
      if (!near && ring.kind === "gravityPit") continue;
      if (ring.kind === "gravityPit") {
        const vortex = this.acquireVortex();
        const rad = Math.max(12, ring.radius);
        vortex.root.scale.setScalar(rad);
        setObjectPhaserPos(vortex.root, ring.x, ring.y, 2);
        tickGravityVortex(vortex.root, this.animT);
        vortex.root.visible = true;
        vortex.used = true;
        continue;
      }
      const slot = this.acquireRing();
      const rad = Math.max(4, ring.radius);
      slot.mesh.scale.set(rad * 2, 1, rad * 2);
      setObjectPhaserPos(slot.mesh, ring.x, ring.y, ring.height ?? 1);
      slot.material.color.setHex(ring.color & 0xffffff);
      slot.material.opacity = ring.opacity;
      slot.mesh.visible = true;
      slot.used = true;
    }

    for (const beam of f.beams) {
      const slot = this.acquireBeam();
      const dx = beam.x1 - beam.x0;
      const dy = beam.y1 - beam.y0;
      const len = Math.hypot(dx, dy) || 1;
      const midX = (beam.x0 + beam.x1) / 2;
      const midY = (beam.y0 + beam.y1) / 2;
      slot.mesh.scale.set(beam.width, 1, len);
      setObjectPhaserPos(slot.mesh, midX, midY, 20);
      slot.mesh.rotation.y = -Math.atan2(dy, dx) + Math.PI / 2;
      slot.material.color.setHex(beam.color & 0xffffff);
      slot.material.opacity = beam.opacity;
      slot.mesh.visible = true;
      slot.used = true;
    }

    const frameWhips = f.whips ?? [];
    for (let wi = 0; wi < frameWhips.length; wi++) {
      this.applyWhip(frameWhips[wi], wi);
    }
    this.syncSkillAura(f);

    for (const e of this.entities) {
      if (!e.used) {
        // Hide only — keep id mapping so cull/re-enter does not remount (asteroid jitter).
        e.entity.setVisible(false);
      }
    }
    for (const r of this.rings) {
      if (!r.used) r.mesh.visible = false;
    }
    for (const s of this.safeZones) {
      if (!s.used) s.root.visible = false;
    }
    for (const b of this.beams) {
      if (!b.used) b.mesh.visible = false;
    }
    for (const w of this.whips) {
      if (!w.used) w.mesh.visible = false;
    }
    for (const v of this.vortices) {
      if (!v.used) v.root.visible = false;
    }

    // HTML overlay layout thrash is a major CPU cost — every other frame is enough.
    this.hudTick++;
    if (this.hudTick % 2 === 0 || f.seq !== this.lastHudSeq) {
      this.lastHudSeq = f.seq;
      this.syncHudOverlay();
    }
  }

  private projectPhaser(
    phaserX: number,
    phaserY: number,
    height: number
  ): { x: number; y: number; visible: boolean } {
    const p = phaserToThree(phaserX, phaserY, height);
    this.proj.set(p.x, p.y, p.z).project(this.camera);
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const x = Math.round((this.proj.x * 0.5 + 0.5) * w);
    const y = Math.round((-this.proj.y * 0.5 + 0.5) * h);
    const visible =
      this.proj.z > -1 &&
      this.proj.z < 1 &&
      x > -80 &&
      y > -40 &&
      x < w + 80 &&
      y < h + 40;
    return { x, y, visible };
  }

  private setHudPos(
    el: HTMLDivElement,
    x: number,
    y: number,
    visible: boolean
  ): void {
    const display = visible ? "block" : "none";
    if (el.dataset.v !== display) {
      el.dataset.v = display;
      el.style.display = display;
    }
    if (!visible) return;
    const key = `${x},${y}`;
    if (el.dataset.pos === key) return;
    el.dataset.pos = key;
    el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;
  }

  private syncHudOverlay(): void {
    const f = this.frame;
    const usedLabels = new Set<string>();
    const usedHp = new Set<string>();
    const hudView = viewRectAround(f.focusX, f.focusY);

    for (const label of f.labels) {
      if (!label.screenSpace && !inViewRect(label.x, label.y, hudView)) {
        continue;
      }
      usedLabels.add(label.id);
      let el = this.labelEls.get(label.id);
      if (!el) {
        el = document.createElement("div");
        el.style.cssText =
          "position:absolute;left:0;top:0;will-change:transform;" +
          "font:12px Arial,sans-serif;white-space:pre;pointer-events:none;" +
          "text-shadow:0 1px 3px #000,0 0 6px #000;padding:2px 6px;";
        this.overlay.appendChild(el);
        this.labelEls.set(label.id, el);
      }
      if (el.dataset.txt !== label.text) {
        el.dataset.txt = label.text;
        el.textContent = label.text;
      }
      const color = label.color ?? "#e7e3d8";
      if (el.dataset.col !== color) {
        el.dataset.col = color;
        el.style.color = color;
      }
      if (label.screenSpace) {
        if (el.dataset.ss !== "1") {
          el.dataset.ss = "1";
          el.style.transform = "none";
          if (label.id === "sector" || label.id === "fps") {
            el.style.background = "rgba(0,0,0,0.55)";
            el.style.borderRadius = "4px";
            el.style.padding = "4px 8px";
          }
        }
        const key = `${label.x},${label.y}`;
        if (el.dataset.pos !== key) {
          el.dataset.pos = key;
          el.style.left = `${label.x}px`;
          el.style.top = `${label.y}px`;
        }
        if (el.dataset.v !== "block") {
          el.dataset.v = "block";
          el.style.display = "block";
        }
      } else {
        if (el.dataset.ss === "1") {
          el.dataset.ss = "0";
          el.style.left = "0";
          el.style.top = "0";
          el.style.background = "transparent";
          el.style.padding = "2px 6px";
          el.dataset.pos = "";
        }
        const scr = this.projectPhaser(label.x, label.y, 40);
        this.setHudPos(el, scr.x, scr.y, scr.visible);
      }
    }

    for (const hp of f.healthBars) {
      if (!inViewRect(hp.x, hp.y, hudView)) continue;
      usedHp.add(hp.id);
      let el = this.hpEls.get(hp.id);
      if (!el) {
        el = document.createElement("div");
        el.style.cssText =
          "position:absolute;left:0;top:0;will-change:transform;" +
          "width:56px;height:6px;border-radius:3px;background:rgba(0,0,0,0.65);" +
          "overflow:hidden;pointer-events:none;border:1px solid rgba(0,0,0,0.8);";
        const fill = document.createElement("div");
        fill.style.cssText = "height:100%;width:100%;transform-origin:left center;";
        el.appendChild(fill);
        this.overlay.appendChild(el);
        this.hpEls.set(hp.id, el);
      }
      const fill = el.firstElementChild as HTMLDivElement | null;
      const ratio = Math.max(0, Math.min(1, hp.ratio));
      const ratioKey = ratio.toFixed(2);
      const bg = hp.low ? "#cc3333" : "#35d06a";
      if (fill && el.dataset.r !== ratioKey) {
        el.dataset.r = ratioKey;
        fill.style.width = `${ratio * 100}%`;
      }
      if (fill && el.dataset.bg !== bg) {
        el.dataset.bg = bg;
        fill.style.background = bg;
      }
      const scr = this.projectPhaser(hp.x, hp.y, 36);
      // HP uses center anchor (-50%,-50%)
      const display = scr.visible ? "block" : "none";
      if (el.dataset.v !== display) {
        el.dataset.v = display;
        el.style.display = display;
      }
      if (scr.visible) {
        const key = `${scr.x},${scr.y}`;
        if (el.dataset.pos !== key) {
          el.dataset.pos = key;
          el.style.transform = `translate3d(${scr.x}px,${scr.y}px,0) translate(-50%,-50%)`;
        }
      }
    }

    for (const [id, el] of this.labelEls) {
      if (!usedLabels.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    }
    for (const [id, el] of this.hpEls) {
      if (!usedHp.has(id)) {
        el.remove();
        this.hpEls.delete(id);
      }
    }
  }

  private acquireEntityById(id: string, kind: string): PooledEntity {
    const existing = this.entityById.get(id);
    if (existing) return existing;

    // Prefer free slots of the same kind; reclaim unused mapped slots last.
    const same = this.entities.find(
      (e) => !e.used && e.entity.entityKind === kind
    );
    if (same) {
      if (same.id && this.entityById.get(same.id) === same) {
        this.entityById.delete(same.id);
      }
      same.id = id;
      this.entityById.set(id, same);
      return same;
    }
    const idle = this.entities.find((e) => !e.used);
    if (idle) {
      if (idle.id && this.entityById.get(idle.id) === idle) {
        this.entityById.delete(idle.id);
      }
      idle.id = id;
      this.entityById.set(id, idle);
      return idle;
    }
    const entity = new EntityMesh3D();
    this.scene.add(entity.root);
    const slot: PooledEntity = { entity, used: false, id };
    this.entities.push(slot);
    this.entityById.set(id, slot);
    return slot;
  }

  private acquireRing(): PooledRing {
    const idle = this.rings.find((r) => !r.used);
    if (idle) return idle;
    const material = new THREE.MeshBasicMaterial({
      color: 0x35d06a,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 24),
      material
    );
    mesh.rotation.x = -Math.PI / 2;
    this.scene.add(mesh);
    const slot: PooledRing = { mesh, material, used: false };
    this.rings.push(slot);
    return slot;
  }

  private acquireSafeZone(): PooledSafeZone {
    const idle = this.safeZones.find((s) => !s.used);
    if (idle) return idle;
    const root = createSafeZoneMesh(0x35d06a);
    this.scene.add(root);
    const slot: PooledSafeZone = { root, used: false };
    this.safeZones.push(slot);
    return slot;
  }

  private acquireBeam(): PooledBeam {
    const idle = this.beams.find((b) => !b.used);
    if (idle) return idle;
    const material = new THREE.MeshBasicMaterial({
      color: 0x66ccff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), material);
    this.scene.add(mesh);
    const slot: PooledBeam = { mesh, material, used: false };
    this.beams.push(slot);
    return slot;
  }

  private acquireWhip(): PooledWhip {
    const idle = this.whips.find((w) => !w.used);
    if (idle) return idle;
    // Soft membrane like createKeeperMesh — continuous tube, not dotted spheres.
    const material = new THREE.MeshLambertMaterial({
      color: 0xc8e8ff,
      emissive: 0xc8e8ff,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 4, 4), material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    const slot: PooledWhip = { mesh, material, used: false };
    this.whips.push(slot);
    return slot;
  }

  private acquireVortex(): { root: THREE.Group; used: boolean } {
    const idle = this.vortices.find((v) => !v.used);
    if (idle) return idle;
    const root = createGravityVortex();
    this.scene.add(root);
    const slot = { root, used: false };
    this.vortices.push(slot);
    return slot;
  }

  /** Skill cast around the local keeper. Gravity pits use the vortex pool. */
  private syncSkillAura(frame: ArenaFrameState): void {
    const aura = frame.skillAura;
    if (!aura) {
      if (this.skillAura) this.skillAura.visible = false;
      return;
    }
    if (this.skillAuraId !== aura.skillId) {
      if (this.skillAura) {
        this.scene.remove(this.skillAura);
        disposeAuraObject(this.skillAura);
        this.skillAura = null;
      }
      this.skillAura = createSkillAura(aura.skillId);
      this.skillAuraId = aura.skillId;
      if (this.skillAura) {
        this.skillAura.scale.setScalar(58);
        this.scene.add(this.skillAura);
      }
    }
    if (!this.skillAura) return;
    setObjectPhaserPos(this.skillAura, aura.x, aura.y, 10);
    this.skillAura.visible = true;
    tickSkillAura(this.skillAura, this.animT);
  }

  /** Continuous thin tentacle ribbon along frame control points. */
  private applyWhip(whip: FrameWhip, index: number): void {
    const raw = whip.points ?? [];
    if (raw.length < 2) return;
    const slot = this.acquireWhip();
    const height = 16;
    const ctrl: THREE.Vector3[] = [];
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      const t = i / Math.max(1, raw.length - 1);
      const midWeight = Math.sin(t * Math.PI);
      const sway =
        Math.sin(this.animT * 4.2 + index * 1.3 + i * 0.7) * 3.2 * midWeight;
      const dx = i > 0 ? p.x - raw[i - 1].x : raw[1].x - raw[0].x;
      const dy = i > 0 ? p.y - raw[i - 1].y : raw[1].y - raw[0].y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const lift =
        height + Math.sin(this.animT * 3.4 + index + i * 0.4) * 2.2 * midWeight;
      ctrl.push(new THREE.Vector3(p.x + nx * sway, lift, p.y + ny * sway));
    }
    const curve = new THREE.CatmullRomCurve3(ctrl, false, "catmullrom", 0.45);
    // Thin but continuous — visible line, not laser-thick.
    const radius = Math.max(2.4, (whip.width ?? 3.2) * 0.7);
    const geo = new THREE.TubeGeometry(curve, 28, radius, 6, false);
    slot.mesh.geometry.dispose();
    slot.mesh.geometry = geo;
    slot.mesh.position.set(0, 0, 0);
    slot.mesh.rotation.set(0, 0, 0);
    slot.mesh.scale.set(1, 1, 1);

    const body = new THREE.Color(whip.color & 0xffffff);
    const membrane = body.clone().lerp(new THREE.Color(0xffffff), 0.28);
    slot.material.color.copy(membrane);
    slot.material.emissive.copy(body);
    slot.material.emissiveIntensity = 0.7;
    slot.material.opacity = Math.min(0.98, Math.max(0.72, whip.opacity ?? 0.94));
    slot.mesh.visible = true;
    slot.used = true;
  }

  resize(): void {
    const w = this.parent.clientWidth || window.innerWidth;
    const h = this.parent.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.starfieldDispose?.();
    this.starfieldDispose = null;
    this.starfieldUpdate = null;
    for (const e of this.entities) {
      this.scene.remove(e.entity.root);
      e.entity.dispose();
    }
    this.entities = [];
    this.entityById.clear();
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.material.dispose();
    }
    this.rings = [];
    for (const s of this.safeZones) {
      this.scene.remove(s.root);
      disposeSafeZoneMesh(s.root);
    }
    this.safeZones = [];
    for (const b of this.beams) {
      this.scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.material.dispose();
    }
    this.beams = [];
    for (const w of this.whips) {
      this.scene.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.material.dispose();
    }
    this.whips = [];
    if (this.skillAura) {
      this.scene.remove(this.skillAura);
      disposeAuraObject(this.skillAura);
      this.skillAura = null;
    }
    for (const v of this.vortices) {
      this.scene.remove(v.root);
      disposeAuraObject(v.root);
    }
    this.vortices = [];
    if (this.edges) {
      this.scene.remove(this.edges);
      this.edges.geometry.dispose();
      (this.edges.material as THREE.Material).dispose();
      this.edges = null;
    }
    disposeTextureCache();
    disposeModelCache();
    this.renderer.dispose();
    for (const el of this.labelEls.values()) el.remove();
    for (const el of this.hpEls.values()) el.remove();
    this.labelEls.clear();
    this.hpEls.clear();
    if (this.overlay.parentNode === this.parent) {
      this.parent.removeChild(this.overlay);
    }
    if (this.canvas.parentNode === this.parent) {
      this.parent.removeChild(this.canvas);
    }
  }
}
