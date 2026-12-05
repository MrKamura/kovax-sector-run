import type Phaser from "phaser";

type KeeperSheetKey = "mob_keeper19" | "mob_keeper20";

function createKeeperAnim(
  scene: Phaser.Scene,
  sheetKey: KeeperSheetKey,
  animKey: string,
  opts?: { frameRate?: number; repeat?: number }
): void {
  if (scene.anims.exists(animKey)) return;
  if (!scene.textures.exists(sheetKey)) return;
  scene.anims.create({
    key: animKey,
    frames: [{ key: sheetKey, frame: 0 }],
    frameRate: opts?.frameRate ?? 6,
    repeat: opts?.repeat ?? -1,
  });
}

/** Keeper clips are single generated frames — 2D sprite sheets are gone. */
export function createSpaceArenaAnimations(scene: Phaser.Scene): void {
  createKeeperAnim(scene, "mob_keeper19", "mob_keeper19_idle");
  createKeeperAnim(scene, "mob_keeper20", "mob_keeper20_idle");
  createKeeperAnim(scene, "mob_keeper19", "mob_keeper19_attack", {
    frameRate: 10,
    repeat: 0,
  });
  createKeeperAnim(scene, "mob_keeper20", "mob_keeper20_attack", {
    frameRate: 10,
    repeat: 0,
  });
  createKeeperAnim(scene, "mob_keeper19", "mob_keeper19_blind");
  createKeeperAnim(scene, "mob_keeper20", "mob_keeper20_blind");

  if (!scene.anims.exists("blackHolePulse") && scene.textures.exists("black_hole_1")) {
    scene.anims.create({
      key: "blackHolePulse",
      frames: [
        { key: "black_hole_1" },
        { key: "black_hole_2" },
        { key: "black_hole_3" },
      ],
      frameRate: 6,
      repeat: -1,
    });
  }
}
