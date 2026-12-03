import { gameStore } from "../../store/gameStore";

const LOW_HEALTH_THRESHOLD = 0.25;

/**
 * Context for HUD world tick: countdowns + low-health feedback.
 */
export interface HudWorldTickContext {
  lastExitCountdownTickAt: number;
  setLastExitCountdownTickAt: (time: number) => void;
  safeZoneLabel?: Phaser.GameObjects.Text;
  safeZoneMovesAt: number;
  blackHoleSprites: Map<
    string,
    { sprite: Phaser.GameObjects.Sprite; countdownLabel: Phaser.GameObjects.Text }
  >;
  health: number;
  maxHealth: number;
  lowHealthVignette?: Phaser.GameObjects.Graphics;
  setLowHealthVignette: (g: Phaser.GameObjects.Graphics) => void;
  lastLowHealthShakeAt: number;
  setLastLowHealthShakeAt: (time: number) => void;
  lastHeartbeatAt: number;
  setLastHeartbeatAt: (time: number) => void;
  cameras: Phaser.Cameras.Scene2D.CameraManager;
  /** Phaser scene clock (ms since scene start) — used for shake/heartbeat cadence */
  timeNow: number;
  add: Phaser.GameObjects.GameObjectFactory;
  audioManager: {
    startLowHealthMusic: () => void;
    stopLowHealthMusic: () => void;
    playHeartbeatSound: () => void;
  };
}

/**
 * Exit / BH / safe-zone countdown labels + low-health vignette/shake/heartbeat.
 */
export function handleHudWorldTick(context: HudWorldTickContext): void {
  const {
    lastExitCountdownTickAt,
    setLastExitCountdownTickAt,
    safeZoneLabel,
    safeZoneMovesAt,
    blackHoleSprites,
    health,
    maxHealth,
    cameras,
    timeNow,
    add,
    audioManager,
  } = context;

  const store = gameStore.getState();
  const exitCountdown = store.exitCountdown;

  if (typeof exitCountdown === "number" && exitCountdown >= 0) {
    const now = Date.now();
    if (now - lastExitCountdownTickAt >= 1000) {
      setLastExitCountdownTickAt(now);
      store.setExitCountdown(Math.max(0, exitCountdown - 1));
    }
  }

  if (safeZoneLabel && safeZoneMovesAt > 0) {
    const remaining = safeZoneMovesAt - Date.now();
    const seconds = Math.max(0, Math.floor(remaining / 1000));
    safeZoneLabel.setText(`${seconds} с`);
  }

  for (const [, entry] of blackHoleSprites) {
    const holeData = entry.sprite.getData("holeData") as
      | { expiresAt: number }
      | undefined;
    if (holeData?.expiresAt) {
      const remaining = holeData.expiresAt - Date.now();
      const seconds = Math.max(0, Math.floor(remaining / 1000));
      entry.countdownLabel.setText(`Закроется: ${seconds} с`);
    }
  }

  const ratio = maxHealth > 0 ? health / maxHealth : 1;
  const lowHealth = health > 0 && ratio < LOW_HEALTH_THRESHOLD;
  store.setLowHealthActive(lowHealth);

  const cam = cameras.main;

  if (lowHealth) {
    audioManager.startLowHealthMusic();
    let vignette = context.lowHealthVignette;
    if (!vignette) {
      vignette = add.graphics().setDepth(9999);
      context.setLowHealthVignette(vignette);
    }
    vignette.setVisible(true);
    vignette.clear();
    vignette.fillStyle(0x8b0000, 0.38);
    vignette.fillRect(cam.scrollX, cam.scrollY, cam.width, cam.height);

    if (timeNow - context.lastLowHealthShakeAt > 700) {
      context.setLastLowHealthShakeAt(timeNow);
      cam.shake(250, 0.002);
    }
    if (timeNow - context.lastHeartbeatAt > 900) {
      context.setLastHeartbeatAt(timeNow);
      audioManager.playHeartbeatSound();
    }
  } else {
    audioManager.stopLowHealthMusic();
    if (context.lowHealthVignette) {
      context.lowHealthVignette.setVisible(false);
    }
  }
}
