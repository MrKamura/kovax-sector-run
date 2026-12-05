import { gameStore } from "../../store/gameStore";
import { getFuryParams, getGravityPitParams } from "../../../server/game/shared/mutation";
import { syncGravityPitGraphics, type WorldSyncScene } from "./worldSync";

/**
 * Context for processing pending server skill effects.
 */
export interface PendingSkillEffectsContext {
  socket: WebSocket | undefined | null;
  sendWorldAction: (action: string, payload?: any) => void;
  player: Phaser.Physics.Arcade.Sprite;
  invulnerableUntil: number;
  setInvulnerableUntil: (time: number) => void;
  lastWorldGravityPits: Array<{
    id: string;
    x: number;
    y: number;
    radius: number;
    expiresAt: number;
    ownerUserId?: string;
  }> | null;
  setLastWorldGravityPits: (pits: any) => void;
}

/**
 * Process pending server skill effects (immunity, healing, fury, teleport, gravity_pit).
 * Called at the start of update() before other processing.
 */
export function handlePendingSkillEffects(context: PendingSkillEffectsContext): void {
  const {
    socket,
    sendWorldAction,
    player,
    invulnerableUntil,
    setInvulnerableUntil,
    lastWorldGravityPits,
    setLastWorldGravityPits,
  } = context;

  const store = gameStore.getState();
  const pending = store.pendingServerSkillEffect;

  if (!pending || socket?.readyState !== WebSocket.OPEN) {
    return;
  }

  if (pending.skillId === "immunity_5s") {
    sendWorldAction("skill_immunity", {
      durationMs: pending.durationMs,
    });
    setInvulnerableUntil(Date.now() + pending.durationMs);
  } else if (pending.skillId === "healing_5s") {
    sendWorldAction("skill_healing", {
      durationMs: pending.durationMs,
    });
  } else if (pending.skillId === "fury_7s") {
    const furyLevel = Math.max(1, gameStore.getState().player?.mutations?.skillLevels?.fury_7s ?? 1);
    const furyParams = getFuryParams(furyLevel);
    sendWorldAction("skill_fury", {
      durationMs: furyParams.durationMs,
      furyDamageMult: furyParams.damageMult,
    });
  } else if (pending.skillId === "teleport_3s") {
    sendWorldAction("skill_teleport", {
      durationMs: pending.durationMs,
    });
  } else if (pending.skillId === "gravity_pit") {
    const x = Math.round(player.x);
    const y = Math.round(player.y);
    const gpLevel = Math.max(1, gameStore.getState().player?.mutations?.skillLevels?.gravity_pit ?? 1);
    const gpParams = getGravityPitParams(gpLevel);
    sendWorldAction("skill_gravity_pit", {
      durationMs: gpParams.durationMs,
      radius: gpParams.radius,
      x,
      y,
    });
    const myUserId = gameStore.getState().user?.id ?? null;
    const optimisticPit = {
      id: `opt-gp-${Date.now()}`,
      x,
      y,
      radius: gpParams.radius,
      expiresAt: Date.now() + gpParams.durationMs,
      ownerUserId: myUserId != null ? String(myUserId) : undefined,
    };
    setLastWorldGravityPits([
      ...(lastWorldGravityPits || []),
      optimisticPit,
    ]);
    syncGravityPitGraphics(player.scene as unknown as WorldSyncScene);
  }

  store.setPendingServerSkillEffect(null);
}