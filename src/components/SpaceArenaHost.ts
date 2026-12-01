import { gameStore } from "@/store/gameStore";
import { createSpaceArenaScene } from "./PhaserArena";

/**
 * Native Phaser host (was SpaceArena.tsx).
 * Mounts Phaser.Game into `parent` and keeps it paused/resumed via setPaused.
 */
export class SpaceArenaHost {
  private parent: HTMLElement;
  private container: HTMLDivElement;
  private game: import("phaser").Game | null = null;
  private sceneKey = "SpaceArenaScene";
  private mounted = false;
  private regenTimer: number | null = null;
  private resizeHandler: (() => void) | null = null;
  private unsubUser: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    console.log("[SpaceArenaHost] constructor() called with parent:", parent);
    this.parent = parent;
    this.container = document.createElement("div");
    this.container.style.width = "100%";
    this.container.style.height = "100%";
    this.container.style.touchAction = "none";
    parent.appendChild(this.container);
    console.log("[SpaceArenaHost] constructor() - container created and appended");
  }

  async start(): Promise<void> {
    console.log("[SpaceArenaHost] start() called");
    if (this.mounted) return;
    this.mounted = true;
    console.log("[SpaceArenaHost] this.container:", this.container);
    console.log("[SpaceArenaHost] container clientWidth:", this.container.clientWidth);
    console.log("[SpaceArenaHost] container clientHeight:", this.container.clientHeight);

    const Phaser = await import("phaser");
    console.log("[SpaceArenaHost] Phaser imported");
    if (!this.mounted) return;

    const { collectResource, consumeEnergy, damagePlayer } =
      gameStore.getState();
    const SpaceArenaScene = createSpaceArenaScene(
      Phaser,
      collectResource,
      consumeEnergy,
      damagePlayer
    );

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    console.log("[SpaceArenaHost] Creating Phaser game with size:", width, height);

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      width,
      height,
      parent: this.container,
      backgroundColor: "#0f1116",
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: "arcade",
        arcade: { debug: false },
      },
      scene: SpaceArenaScene,
    });
    console.log("[SpaceArenaHost] Phaser game created:", this.game);
    console.log("[SpaceArenaHost] this.container:", this.container);
    console.log("[SpaceArenaHost] container.clientWidth:", this.container.clientWidth);
    console.log("[SpaceArenaHost] container.clientHeight:", this.container.clientHeight);
    console.log("[SpaceArenaHost] container.innerHTML:", this.container.innerHTML);
    this.sceneKey = "SpaceArenaScene";

    this.resizeHandler = () => {
      const nextWidth = this.container.clientWidth || window.innerWidth;
      const nextHeight = this.container.clientHeight || window.innerHeight;
      this.game?.scale.resize(nextWidth, nextHeight);
    };
    window.addEventListener("resize", this.resizeHandler);

    this.syncRegenTimer(gameStore.getState().user?.id ?? null);
    this.unsubUser = gameStore.subscribe((state) => {
      this.syncRegenTimer(state.user?.id ?? null);
    });
  }

  setPaused(paused: boolean): void {
    const game = this.game;
    if (!game) return;
    try {
      if (paused) game.scene.pause(this.sceneKey);
      else game.scene.resume(this.sceneKey);
    } catch {
      game.scene.getScenes(false).forEach((scene) => {
        if (paused) scene.scene.pause();
        else scene.scene.resume();
      });
    }
  }

  private syncRegenTimer(userId: number | null): void {
    console.log("[SpaceArenaHost] syncRegenTimer() called with userId:", userId);
    if (this.regenTimer != null) {
      window.clearInterval(this.regenTimer);
      this.regenTimer = null;
    }
    if (!userId) return;
    this.regenTimer = window.setInterval(() => {
      void gameStore.getState().loadPlayer();
    }, 3000);
    console.log("[SpaceArenaHost] syncRegenTimer() - setInterval created");
  }

  destroy(): void {
    this.mounted = false;
    if (this.regenTimer != null) {
      window.clearInterval(this.regenTimer);
      this.regenTimer = null;
    }
    this.unsubUser?.();
    this.unsubUser = null;
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
    if (this.container.parentNode === this.parent) {
      this.parent.removeChild(this.container);
    }
  }
}
