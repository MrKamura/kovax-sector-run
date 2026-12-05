import type Phaser from "phaser";
import type {
  KeeperAccent,
  KeeperAppearance,
} from "../../../server/game/shared/keeperAppearance";
import { computeKeeperAppearance } from "../../../server/game/shared/keeperAppearance";
import { getShipScale } from "./playerHelpers";

const AURA_DATA_KEY = "keeperAura";
const ADDONS_DATA_KEY = "keeperAddons";
const APPEARANCE_DATA_KEY = "keeperAppearanceKey";

/** Accent → generated overlay texture (ADD blend; black becomes invisible). */
export const KEEPER_ADDON_BY_ACCENT: Record<KeeperAccent, string> = {
  shield: "addon_shield_ring",
  fury: "addon_rage_spikes",
  warp: "addon_warp_haze",
  heal: "addon_heal_aura",
  beam: "addon_beam_fins",
  gravity: "addon_gravity_rings",
  haste: "addon_haste_trails",
};

export const KEEPER_ADDON_ASSET_KEYS = Array.from(
  new Set(Object.values(KEEPER_ADDON_BY_ACCENT))
);

export function appearanceCacheKey(a: KeeperAppearance): string {
  return `${a.archetype}|${a.sizeTier}|${a.scale}|${a.tint}|${a.glow}|${a.dnaSeed ?? 0}|${a.accents.join(",")}`;
}

/** Apply tint / visual scale / aura / accent sprite add-ons. */
export function applyKeeperAppearanceToSprite(
  scene: Phaser.Scene,
  sprite: Phaser.Physics.Arcade.Sprite,
  shipChoice: string | null | undefined,
  appearance: KeeperAppearance | null | undefined,
  opts?: { updateBody?: boolean }
): void {
  const app = appearance ?? computeKeeperAppearance(1, {});
  const key = appearanceCacheKey(app);
  if (sprite.getData(APPEARANCE_DATA_KEY) === key) {
    syncKeeperVisuals(sprite);
    return;
  }
  sprite.setData(APPEARANCE_DATA_KEY, key);
  sprite.setData("appearance", app);

  const base = getShipScale(shipChoice);
  sprite.setScale(base * app.scale);
  if (app.tint === 0xffffff) {
    sprite.clearTint();
  } else {
    sprite.setTint(app.tint);
  }

  ensureAura(scene, sprite, app);
  ensureAddons(scene, sprite, app);

  if (opts?.updateBody !== false) {
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      const ratio = app.scale > 0 ? app.collisionScale / app.scale : 1;
      const radius =
        Math.max(sprite.displayWidth, sprite.displayHeight) * 0.35 * ratio;
      body.setCircle(radius);
      body.setOffset(
        sprite.displayWidth / 2 - radius,
        sprite.displayHeight / 2 - radius
      );
    }
  }
}

function ensureAura(
  scene: Phaser.Scene,
  sprite: Phaser.Physics.Arcade.Sprite,
  app: KeeperAppearance
): void {
  let aura = sprite.getData(AURA_DATA_KEY) as Phaser.GameObjects.Arc | undefined;
  if (!aura || !aura.active) {
    aura = scene.add.circle(sprite.x, sprite.y, 28, app.tint, 0);
    aura.setDepth((sprite.depth || 0) - 1);
    sprite.setData(AURA_DATA_KEY, aura);
    sprite.once("destroy", () => {
      destroyKeeperVisuals(sprite);
    });
  }
  const radius = Math.max(sprite.displayWidth, sprite.displayHeight) * 0.55;
  aura.setRadius(radius);
  aura.setFillStyle(app.tint, Math.min(0.22, 0.05 + app.glow * 0.18));
  aura.setStrokeStyle(2, app.tint, Math.min(0.55, 0.15 + app.glow * 0.4));
  aura.setPosition(sprite.x, sprite.y);
  aura.setVisible(app.glow > 0.05 || app.archetype !== "base");
}

function ensureAddons(
  scene: Phaser.Scene,
  sprite: Phaser.Physics.Arcade.Sprite,
  app: KeeperAppearance
): void {
  clearAddons(sprite);

  const addons: Phaser.GameObjects.Image[] = [];
  const size = Math.max(sprite.displayWidth, sprite.displayHeight);
  const accents = app.accents.slice(0, 4);

  accents.forEach((accent, index) => {
    const tex = KEEPER_ADDON_BY_ACCENT[accent];
    if (!tex || !scene.textures.exists(tex)) return;
    const img = scene.add.image(sprite.x, sprite.y, tex);
    img.setBlendMode("ADD");
    img.setDepth((sprite.depth || 0) + 1 + index * 0.01);
    // Slight size variation so stacked overlays don't look identical
    const scale = (size / Math.max(img.width, 1)) * (0.95 + index * 0.06);
    img.setScale(scale);
    img.setAlpha(0.55 + app.glow * 0.35);
    img.setRotation(sprite.rotation);

    // Gentle idle motion for haze / rings
    if (accent === "warp" || accent === "gravity" || accent === "shield") {
      scene.tweens.add({
        targets: img,
        angle: accent === "gravity" ? -360 : 360,
        duration: accent === "warp" ? 14000 : 9000,
        repeat: -1,
        ease: "Linear",
      });
    } else if (accent === "fury" || accent === "beam") {
      scene.tweens.add({
        targets: img,
        alpha: { from: 0.45, to: Math.min(0.95, 0.55 + app.glow * 0.4) },
        duration: 700,
        yoyo: true,
        repeat: -1,
      });
    }

    addons.push(img);
  });

  sprite.setData(ADDONS_DATA_KEY, addons);
}

function clearAddons(sprite: Phaser.Physics.Arcade.Sprite): void {
  const addons = sprite.getData(ADDONS_DATA_KEY) as
    | Phaser.GameObjects.Image[]
    | undefined;
  if (addons?.length) {
    for (const img of addons) {
      img.destroy();
    }
  }
  sprite.setData(ADDONS_DATA_KEY, []);
}

export function syncAuraPosition(sprite: Phaser.Physics.Arcade.Sprite): void {
  syncKeeperVisuals(sprite);
}

export function syncKeeperVisuals(sprite: Phaser.Physics.Arcade.Sprite): void {
  const aura = sprite.getData(AURA_DATA_KEY) as Phaser.GameObjects.Arc | undefined;
  if (aura?.active) {
    aura.setPosition(sprite.x, sprite.y);
    aura.setDepth((sprite.depth || 0) - 1);
  }
  const addons = sprite.getData(ADDONS_DATA_KEY) as
    | Phaser.GameObjects.Image[]
    | undefined;
  if (addons?.length) {
    addons.forEach((img, i) => {
      if (!img.active) return;
      img.setPosition(sprite.x, sprite.y);
      // Keep fury/beam aligned with ship facing; spinning ones keep tween angle
      const accent = (sprite.getData("appearance") as KeeperAppearance | undefined)
        ?.accents?.[i];
      if (accent === "fury" || accent === "beam" || accent === "haste" || accent === "heal") {
        img.setRotation(sprite.rotation);
      }
      img.setDepth((sprite.depth || 0) + 1 + i * 0.01);
    });
  }
}

export function destroyKeeperAura(sprite: Phaser.Physics.Arcade.Sprite): void {
  destroyKeeperVisuals(sprite);
}

export function destroyKeeperVisuals(sprite: Phaser.Physics.Arcade.Sprite): void {
  const aura = sprite.getData(AURA_DATA_KEY) as
    | Phaser.GameObjects.Graphics
    | Phaser.GameObjects.Arc
    | undefined;
  aura?.destroy();
  sprite.setData(AURA_DATA_KEY, undefined);
  clearAddons(sprite);
  sprite.setData(APPEARANCE_DATA_KEY, undefined);
}
