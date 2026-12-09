import { useEffect, useRef } from "react";
import { gameStore } from "@/store/gameStore";
import { createSpaceArenaScene } from "./PhaserArena";
import {
  Arena3DView,
  attachArena3DView,
  isArena3DEnabled,
} from "./Arena3D";
import { preloadCosmicCellGlb, preloadKeeperLightningGlb, preloadKeeperSpeedEffectGlb } from "./Arena3D/createKeeperMesh";

type SpaceArenaProps = {
  paused?: boolean;
};

const SpaceArena = ({ paused = false }: SpaceArenaProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<import("phaser").Game | null>(null);
  const arena3dRef = useRef<Arena3DView | null>(null);
  const sceneKeyRef = useRef<string>("SpaceArenaScene");
  const userId = gameStore.getState().user?.id;
  const arena3d = isArena3DEnabled();

  useEffect(() => {
    let game: import("phaser").Game | null = null;
    let arena3dView: Arena3DView | null = null;
    let mounted = true;

    const boot = async () => {
      const Phaser = await import("phaser");
      if (!mounted || !containerRef.current) {
        return;
      }

      const parent = containerRef.current;
      parent.style.position = "relative";

      if (arena3d) {
        // Preload GLB models before starting
        await Promise.all([
          preloadCosmicCellGlb(),
          preloadKeeperLightningGlb(),
          preloadKeeperSpeedEffectGlb(),
        ]);
        
        arena3dView = new Arena3DView(parent);
        arena3dRef.current = arena3dView;
        attachArena3DView(arena3dView);
        arena3dView.start();
      }

      const { collectResource } = gameStore.getState();
      const { consumeEnergy } = gameStore.getState();
      const { damagePlayer } = gameStore.getState();
      const SpaceArenaScene = createSpaceArenaScene(
        Phaser,
        collectResource,
        consumeEnergy,
        damagePlayer
      );

      const width = parent.clientWidth || window.innerWidth;
      const height = parent.clientHeight || window.innerHeight;

      game = new Phaser.Game({
        // When Arena3D is on, keep Phaser on Canvas so only Three owns WebGL.
        type: arena3d ? Phaser.CANVAS : Phaser.AUTO,
        width,
        height,
        parent,
        backgroundColor: arena3d ? "#00000000" : "#0f1116",
        transparent: arena3d,
        banner: false,
        // Arena3D: skip canvas clears (camera muted) to save CPU on the dual loop.
        render: {
          antialias: !arena3d,
          transparent: arena3d,
          clearBeforeRender: !arena3d,
          powerPreference: arena3d ? "low-power" : "default",
        },
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        physics: {
          default: "arcade",
          arcade: {
            debug: false,
          },
        },
        scene: SpaceArenaScene,
      });
      gameRef.current = game;
      sceneKeyRef.current = "SpaceArenaScene";

      if (arena3d && game.canvas) {
        // Keep full-size hit target under the Three canvas (pointer-events none on Three).
        game.canvas.style.opacity = "0";
        game.canvas.style.position = "absolute";
        game.canvas.style.inset = "0";
        game.canvas.style.zIndex = "0";
      }

      const resize = () => {
        const nextWidth = containerRef.current?.clientWidth ?? window.innerWidth;
        const nextHeight =
          containerRef.current?.clientHeight ?? window.innerHeight;
        game?.scale.resize(nextWidth, nextHeight);
        arena3dView?.resize();
      };
      window.addEventListener("resize", resize);
      game.events.once("destroy", () => {
        window.removeEventListener("resize", resize);
      });
    };

    void boot();

    return () => {
      mounted = false;
      attachArena3DView(null);
      arena3dView?.dispose();
      arena3dView = null;
      arena3dRef.current = null;
      if (game) {
        game.destroy(true);
      }
      if (gameRef.current === game) {
        gameRef.current = null;
      }
    };
  }, [arena3d]);

  useEffect(() => {
    const game = gameRef.current;
    arena3dRef.current?.setPaused(paused);
    if (!game) {
      return;
    }
    if (paused) {
      try {
        game.scene.pause(sceneKeyRef.current);
      } catch {
        game.scene.getScenes(false).forEach((scene) => scene.scene.pause());
      }
    } else {
      try {
        game.scene.resume(sceneKeyRef.current);
      } catch {
        game.scene.getScenes(false).forEach((scene) => scene.scene.resume());
      }
    }
  }, [paused]);

  useEffect(() => {
    if (!userId) {
      return;
    }
    const id = window.setInterval(() => {
      void gameStore.getState().loadPlayer();
    }, 3000);
    return () => window.clearInterval(id);
  }, [userId]);

  return (
    <div
      ref={containerRef}
      style={{ width: "100%", height: "100%", touchAction: "none" }}
    />
  );
};

export default SpaceArena;
