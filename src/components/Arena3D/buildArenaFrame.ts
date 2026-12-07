import type {
  KeeperAccent,
  KeeperArchetype,
  KeeperAppearance,
} from "../../../server/game/shared/keeperAppearance";
import type {
  ArenaFrameState,
  FrameBeam,
  FrameBillboard,
  FrameEnergyBar,
  FrameHealthBar,
  FrameKeeperAppearance,
  FrameLabel,
  FrameRing,
  FrameWhip,
} from "./ArenaFrameState";
import { getShipTexture } from "../PhaserArena/playerHelpers";
import { MONSTER_DEFS } from "../PhaserArena/monsterDefs";
import { monsterNameColor } from "../PhaserArena/utils";
import { gameStore } from "../../store/gameStore";
import {
  circleHitsView,
  inViewRect,
  viewRectAround,
  type ViewRect,
} from "./viewBounds";

function enemyDisplayName(textureKey: string | undefined): string {
  if (!textureKey) return "Тварь";
  return MONSTER_DEFS[textureKey]?.name ?? "Тварь";
}

function toFrameAppearance(
  raw: unknown,
  fallbackTint?: number
): FrameKeeperAppearance | undefined {
  if (!raw || typeof raw !== "object") {
    if (fallbackTint != null && fallbackTint !== 0xffffff) {
      return {
        sizeTier: 1,
        tint: fallbackTint,
        glow: 0.12,
        archetype: "base",
        accents: [],
        dnaSeed: 0,
      };
    }
    return undefined;
  }
  const a = raw as Partial<KeeperAppearance>;
  const sizeTier = ([1, 2, 3, 4, 5, 6] as const).includes(
    a.sizeTier as 1 | 2 | 3 | 4 | 5 | 6
  )
    ? (a.sizeTier as 1 | 2 | 3 | 4 | 5 | 6)
    : 1;
  const accents = Array.isArray(a.accents)
    ? (a.accents.filter(Boolean) as KeeperAccent[])
    : [];
  const archetype = (a.archetype ?? "base") as KeeperArchetype;
  return {
    sizeTier,
    tint: typeof a.tint === "number" ? a.tint : fallbackTint ?? 0xffffff,
    glow: typeof a.glow === "number" ? a.glow : 0.12,
    archetype,
    accents,
    dnaSeed: typeof a.dnaSeed === "number" ? a.dnaSeed >>> 0 : 0,
  };
}

type SpriteLike = {
  active?: boolean;
  visible?: boolean;
  x: number;
  y: number;
  rotation: number;
  scaleX?: number;
  scale?: number;
  alpha?: number;
  texture?: { key?: string };
  /** Phaser Frame or plain { index } — read via helper. */
  frame?: unknown;
  tintTopLeft?: number;
  getData?: (key: string) => unknown;
};

function frameIndex(sprite: SpriteLike): number {
  const f = sprite.frame as { index?: number; name?: string } | null | undefined;
  if (f && typeof f.index === "number") return f.index;
  return 0;
}

type TextLike = {
  text?: string;
  x?: number;
  y?: number;
  visible?: boolean;
  style?: { color?: string };
  active?: boolean;
};

type OtherPlayerEntry = {
  sprite: SpriteLike;
  nickname?: string | null;
  nameText?: TextLike;
};

type BlackHoleEntry = {
  sprite: SpriteLike;
  label?: TextLike;
  countdownLabel?: TextLike;
};

export type ArenaFrameSource = {
  seq: number;
  focusX: number;
  focusY: number;
  /** Sector playable size (defaults to base 2200×1600 if omitted). */
  mapWidth?: number;
  mapHeight?: number;
  localPlayer?: SpriteLike | null;
  localShipChoice?: string | null;
  localPilotName?: string | null;
  localHealth?: number;
  localMaxHealth?: number;
  localEnergy?: number;
  localMaxEnergy?: number;
  localAppearanceTint?: number;
  localAppearanceScale?: number;
  otherPlayers?: Map<number, OtherPlayerEntry> | Iterable<[number, OtherPlayerEntry]>;
  enemySprites?: Map<number, SpriteLike> | Iterable<[number, SpriteLike]>;
  asteroidSprites?: Map<number, SpriteLike> | Iterable<[number, SpriteLike]>;
  pickupSprites?: Map<number, SpriteLike> | Iterable<[number, SpriteLike]>;
  lasers?: { getChildren?: () => unknown[] } | null;
  remoteLasers?: { getChildren?: () => unknown[] } | null;
  safeZone?: {
    x: number;
    y: number;
    radius: number;
    color?: string;
  } | null;
  safeZoneLabel?: string | null;
  gravityPits?: Array<{
    id: string;
    x: number;
    y: number;
    radius: number;
    expiresAt: number;
  }>;
  blackHoleSprites?: Map<string, BlackHoleEntry> | Iterable<[string, BlackHoleEntry]>;
  continuousLaserBeams?: Array<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    color?: number;
  }>;
  /** Local active skill (shield, haste, heal, fury, teleport, beam). */
  skillAura?: { skillId: string; x: number; y: number } | null;
  /** Venom-style tentacle whips (preferred over straight beams). */
  whips?: Array<{
    points: Array<{ x: number; y: number }>;
    color?: number;
    opacity?: number;
    width?: number;
  }>;
  /** Screen-space HUD lines (sector, FPS, …). */
  hudLabels?: Array<{
    id: string;
    x: number;
    y: number;
    text: string;
    color?: string;
  }>;
  /** World-anchored floating texts (buffs, invuln, …). */
  floatingLabels?: Array<{
    id: string;
    x: number;
    y: number;
    text: string;
    color?: string;
  }>;
};

function iterMap<K, V>(
  map: Map<K, V> | Iterable<[K, V]> | undefined
): Array<[K, V]> {
  if (!map) return [];
  return Array.from(map as Iterable<[K, V]>);
}

function spriteBillboard(
  id: string,
  kind: FrameBillboard["kind"],
  sprite: SpriteLike,
  opts?: {
    textureKey?: string;
    tint?: number;
    scale?: number;
    height?: number;
    appearance?: FrameKeeperAppearance;
    speed?: number;
  }
): FrameBillboard | null {
  if (sprite.active === false) return null;
  const textureKey =
    opts?.textureKey ??
    sprite.texture?.key ??
    (typeof sprite.getData === "function"
      ? (sprite.getData("textureKey") as string | undefined)
      : undefined);
  if (!textureKey) return null;
  const scale =
    opts?.scale ??
    (typeof sprite.scaleX === "number"
      ? sprite.scaleX
      : typeof sprite.scale === "number"
        ? sprite.scale
        : 1);
  const tint =
    opts?.tint ??
    (typeof sprite.tintTopLeft === "number" ? sprite.tintTopLeft : 0xffffff);
  const appearance =
    opts?.appearance ??
    toFrameAppearance(
      typeof sprite.getData === "function"
        ? sprite.getData("appearance")
        : undefined,
      tint === 0 ? 0xffffff : tint
    );
  return {
    id,
    kind,
    x: sprite.x,
    y: sprite.y,
    rotation: sprite.rotation ?? 0,
    textureKey,
    frame: frameIndex(sprite),
    scale,
    tint: tint === 0 ? 0xffffff : tint,
    opacity: sprite.alpha ?? 1,
    height: opts?.height ?? 28,
    appearance,
    speed: opts?.speed,
  };
}

function parseCssColor(color: string | undefined, fallback: number): number {
  if (!color) return fallback;
  if (color.startsWith("#") && (color.length === 7 || color.length === 4)) {
    if (color.length === 4) {
      const r = color[1];
      const g = color[2];
      const b = color[3];
      return parseInt(`${r}${r}${g}${g}${b}${b}`, 16);
    }
    return parseInt(color.slice(1), 16);
  }
  return fallback;
}

function pushTextLabel(
  labels: FrameLabel[],
  id: string,
  textObj: TextLike | undefined,
  fallback?: { x: number; y: number; text?: string; color?: string }
): void {
  const text = (textObj?.text ?? fallback?.text ?? "").trim();
  if (!text) return;
  if (textObj && textObj.visible === false) return;
  labels.push({
    id,
    x: textObj?.x ?? fallback?.x ?? 0,
    y: textObj?.y ?? fallback?.y ?? 0,
    text,
    color: textObj?.style?.color ?? fallback?.color ?? "#e7e3d8",
  });
}

/** Build a render snapshot from Phaser (or any) arena sources. */
export function buildArenaFrame(src: ArenaFrameSource): ArenaFrameState {
  const billboards: FrameBillboard[] = [];
  const rings: FrameRing[] = [];
  const beams: FrameBeam[] = [];
  const whips: FrameWhip[] = [];
  const healthBars: FrameHealthBar[] = [];
  const energyBars: FrameEnergyBar[] = [];
  const labels: FrameLabel[] = [];

  // Stream only the camera window — off-screen entities never enter Three pools.
  const view: ViewRect = viewRectAround(src.focusX, src.focusY);
  const asteroidView = viewRectAround(src.focusX, src.focusY, {
    halfW: 900,
    halfH: 740,
  });
  const seen = (x: number, y: number, rect: ViewRect = view) =>
    inViewRect(x, y, rect);

  const local = src.localPlayer;
  if (local) {
    const rawApp = local.getData?.("appearance");
    const frameApp = toFrameAppearance(
      rawApp,
      src.localAppearanceTint
    );
    const appScale =
      rawApp && typeof rawApp === "object" && typeof (rawApp as KeeperAppearance).scale === "number"
        ? (rawApp as KeeperAppearance).scale
        : undefined;
    const leanRaw = local.getData?.("attackLean");
    const attackLean =
      typeof leanRaw === "number" && Number.isFinite(leanRaw)
        ? Math.max(0, Math.min(1, leanRaw))
        : undefined;
    // Calculate speed from sprite velocity (for trail effect)
    const body = (local as { body?: { velocity?: { x: number; y: number } } }).body;
    const speed = body?.velocity 
      ? Math.hypot(body.velocity.x, body.velocity.y) 
      : 0;
    
    const bb = spriteBillboard("local-player", "player", local, {
      textureKey: getShipTexture(src.localShipChoice),
      tint: src.localAppearanceTint ?? frameApp?.tint ?? 0xffffff,
      scale: src.localAppearanceScale ?? appScale,
      height: 32,
      appearance: frameApp,
      speed,
    });
    if (bb) {
      if (attackLean != null && attackLean > 0.01) bb.attackLean = attackLean;
      billboards.push(bb);
    }

    const maxH = src.localMaxHealth ?? 100;
    const hp = src.localHealth ?? maxH;
    if (maxH > 0) {
      healthBars.push({
        id: "local-hp",
        x: local.x,
        y: local.y - 50,
        ratio: Math.max(0, Math.min(1, hp / maxH)),
        low: hp / maxH < 0.25,
      });
      // Represent health as a small ring for Phase 2 (no HTML overlay dependency).
      rings.push({
        id: "local-hp-ring",
        kind: "aura",
        x: local.x,
        y: local.y,
        radius: 36,
        color: hp / maxH < 0.25 ? 0xcc3333 : 0x35d06a,
        opacity: 0.35,
        height: 2,
      });
    }

    // Energy bar for local player
    const energy = src.localEnergy ?? 0;
    const maxEnergy = src.localMaxEnergy ?? 10;
    if (maxEnergy > 0) {
      energyBars.push({
        id: "local-energy",
        x: local.x,
        y: local.y - 62,
        ratio: Math.max(0, Math.min(1, energy / maxEnergy)),
        low: energy / maxEnergy < 0.2,
      });
    }

    const pilot = (src.localPilotName ?? "").trim();
    if (pilot) {
      labels.push({
        id: "local-name",
        x: local.x,
        y: local.y - 68,
        text: pilot,
        color: "#e7e3d8",
      });
    }

    const auraTint = frameApp?.tint;
    if (auraTint && auraTint !== 0xffffff) {
      rings.push({
        id: "local-aura",
        kind: "aura",
        x: local.x,
        y: local.y,
        radius: 40 * (src.localAppearanceScale ?? appScale ?? 1),
        color: auraTint,
        opacity: 0.2,
        height: 1,
      });
    }
  }

  for (const [userId, entry] of iterMap(src.otherPlayers)) {
    if (!seen(entry.sprite.x, entry.sprite.y)) continue;
    const frameApp = toFrameAppearance(entry.sprite.getData?.("appearance"));
    const bb = spriteBillboard(`remote-${userId}`, "remote", entry.sprite, {
      height: 32,
      appearance: frameApp,
      tint: frameApp?.tint,
    });
    if (bb) billboards.push(bb);
    const health = entry.sprite.getData?.("health") as number | undefined;
    const maxHealth = entry.sprite.getData?.("maxHealth") as number | undefined;
    if (typeof health === "number" && typeof maxHealth === "number" && maxHealth > 0) {
      healthBars.push({
        id: `remote-hp-${userId}`,
        x: entry.sprite.x,
        y: entry.sprite.y - 50,
        ratio: Math.max(0, Math.min(1, health / maxHealth)),
        low: health / maxHealth < 0.25,
      });
    }
    pushTextLabel(labels, `remote-name-${userId}`, entry.nameText, {
      x: entry.sprite.x,
      y: entry.sprite.y - 68,
      text: entry.nickname ?? undefined,
      color: "#e7e3d8",
    });
  }

  const playerLevel = gameStore.getState().player?.level ?? 1;

  for (const [id, sprite] of iterMap(src.enemySprites)) {
    if (!seen(sprite.x, sprite.y)) continue;
    const raw =
      typeof sprite.scaleX === "number"
        ? sprite.scaleX
        : typeof sprite.scale === "number"
          ? sprite.scale
          : 0.95;
    const bb = spriteBillboard(`enemy-${id}`, "enemy", sprite, {
      height: 26,
      // Don't let tiny Phaser sprite scales shrink 3D monsters into invisibility.
      scale: Math.max(0.9, raw),
    });
    if (bb) billboards.push(bb);

    const level = Number(sprite.getData?.("level") ?? 1) || 1;
    const health = Number(sprite.getData?.("health"));
    const maxHealth = Number(sprite.getData?.("maxHealth"));
    const textureKey = sprite.texture?.key;
    labels.push({
      id: `enemy-name-${id}`,
      x: sprite.x,
      y: sprite.y - 70,
      text: `${enemyDisplayName(textureKey)} Lv.${level}`,
      color: monsterNameColor(level, playerLevel),
    });
    if (Number.isFinite(health) && Number.isFinite(maxHealth) && maxHealth > 0) {
      const ratio = Math.max(0, Math.min(1, health / maxHealth));
      healthBars.push({
        id: `enemy-hp-${id}`,
        x: sprite.x,
        y: sprite.y - 52,
        ratio,
        low: ratio < 0.35,
      });
    }
  }

  for (const [id, sprite] of iterMap(src.asteroidSprites)) {
    if (!seen(sprite.x, sprite.y, asteroidView)) continue;
    const bb = spriteBillboard(`asteroid-${id}`, "asteroid", sprite, {
      height: 18,
    });
    if (bb) billboards.push(bb);
  }

  for (const [id, sprite] of iterMap(src.pickupSprites)) {
    if (!seen(sprite.x, sprite.y)) continue;
    const raw =
      typeof sprite.scaleX === "number"
        ? sprite.scaleX
        : typeof sprite.scale === "number"
          ? sprite.scale
          : 0.8;
    const bb = spriteBillboard(`pickup-${id}`, "pickup", sprite, {
      height: 22,
      // Phaser 2D scale (~0.8) is large for volumetric pickups.
      scale: Math.min(0.7, raw * 0.75),
    });
    if (bb) billboards.push(bb);
  }

  const pushLasers = (
    group: { getChildren?: () => unknown[] } | null | undefined,
    prefix: string
  ) => {
    const children = group?.getChildren?.() ?? [];
    children.forEach((child, i) => {
      const laser = child as SpriteLike;
      if (!laser || laser.active === false) return;
      if (!seen(laser.x, laser.y)) return;
      const bb = spriteBillboard(`${prefix}-${i}`, "projectile", laser, {
        height: 16,
        scale: typeof laser.scaleX === "number" ? laser.scaleX : 1,
      });
      if (bb) billboards.push(bb);
    });
  };
  pushLasers(src.lasers, "laser");
  pushLasers(src.remoteLasers, "rlaser");

  for (const [id, entry] of iterMap(src.blackHoleSprites)) {
    if (!seen(entry.sprite.x, entry.sprite.y)) continue;
    const holeData = entry.sprite.getData?.("holeData") as
      | { type?: string; targetColor?: string }
      | undefined;
    const textureKey =
      holeData?.type === "warp"
        ? "black_hole_2"
        : holeData?.type === "same"
          ? "black_hole_3"
          : entry.sprite.texture?.key ?? "black_hole_1";
    let tint: number | undefined;
    const tc = holeData?.targetColor;
    if (typeof tc === "string" && /^#?[0-9a-fA-F]{6}$/.test(tc)) {
      tint = parseInt(tc.replace("#", ""), 16);
    }
    const rawScale =
      typeof entry.sprite.scaleX === "number"
        ? entry.sprite.scaleX
        : typeof entry.sprite.scale === "number"
          ? entry.sprite.scale
          : 1.5;
    const bb = spriteBillboard(`bh-${id}`, "blackHole", entry.sprite, {
      height: 28,
      textureKey,
      tint,
      // Phaser tween ~1.5–1.7 is for 2D sprites; keep 3D holes smaller.
      scale: Math.min(1.15, rawScale * 0.7),
    });
    if (bb) billboards.push(bb);
    pushTextLabel(labels, `bh-label-${id}`, entry.label);
    pushTextLabel(labels, `bh-cd-${id}`, entry.countdownLabel);
  }

  if (
    src.safeZone &&
    circleHitsView(
      src.safeZone.x,
      src.safeZone.y,
      src.safeZone.radius,
      view
    )
  ) {
    rings.push({
      id: "safe-zone",
      kind: "safeZone",
      x: src.safeZone.x,
      y: src.safeZone.y,
      radius: src.safeZone.radius,
      color: parseCssColor(src.safeZone.color, 0x35d06a),
      opacity: 0.22,
      height: 1,
    });
    const szLabel = (src.safeZoneLabel ?? "").trim();
    if (szLabel) {
      labels.push({
        id: "safe-zone-label",
        x: src.safeZone.x,
        y: src.safeZone.y - src.safeZone.radius - 12,
        text: szLabel,
        color: src.safeZone.color ?? "#35d06a",
      });
    }
  }

  const now = Date.now();
  for (const pit of src.gravityPits ?? []) {
    if (pit.expiresAt <= now) continue;
    if (!circleHitsView(pit.x, pit.y, pit.radius, view)) continue;
    rings.push({
      id: `gp-${pit.id}`,
      kind: "gravityPit",
      x: pit.x,
      y: pit.y,
      radius: pit.radius,
      color: 0x9b59b6,
      opacity: 0.28,
      height: 1,
    });
  }

  (src.whips ?? []).forEach((whip, i) => {
    const pts = whip.points ?? [];
    if (pts.length < 2) return;
    const anyInView = pts.some((p) => seen(p.x, p.y));
    if (!anyInView) return;
    whips.push({
      id: `whip-${i}`,
      points: pts.map((p) => ({ x: p.x, y: p.y })),
      color: whip.color ?? 0xff3b3b,
      opacity: whip.opacity ?? 0.92,
      width: whip.width ?? 7,
    });
  });

  // Legacy straight beams (fallback if no whips published).
  if (whips.length === 0) {
    (src.continuousLaserBeams ?? []).forEach((beam, i) => {
      if (!seen(beam.x0, beam.y0) && !seen(beam.x1, beam.y1)) return;
      beams.push({
        id: `beam-${i}`,
        x0: beam.x0,
        y0: beam.y0,
        x1: beam.x1,
        y1: beam.y1,
        color: beam.color ?? 0x66e0ff,
        opacity: 0.9,
        width: 6,
      });
    });
  }

  for (const fl of src.floatingLabels ?? []) {
    const text = (fl.text ?? "").trim();
    if (!text) continue;
    if (!seen(fl.x, fl.y)) continue;
    labels.push({
      id: fl.id,
      x: fl.x,
      y: fl.y,
      text,
      color: fl.color ?? "#e7e3d8",
    });
  }

  for (const hl of src.hudLabels ?? []) {
    const text = (hl.text ?? "").trim();
    if (!text) continue;
    labels.push({
      id: hl.id,
      x: hl.x,
      y: hl.y,
      text,
      color: hl.color ?? "#9fd9b2",
      screenSpace: true,
    });
  }

  return {
    seq: src.seq,
    focusX: src.focusX,
    focusY: src.focusY,
    mapWidth: Math.max(1, src.mapWidth ?? 2200),
    mapHeight: Math.max(1, src.mapHeight ?? 1600),
    billboards,
    rings,
    beams,
    whips,
    skillAura:
      src.skillAura && src.skillAura.skillId !== "gravity_pit"
        ? { skillId: src.skillAura.skillId, x: src.skillAura.x, y: src.skillAura.y }
        : null,
    labels,
    healthBars,
    energyBars,
  };
}
