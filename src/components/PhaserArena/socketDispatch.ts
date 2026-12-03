import { gameStore } from "@/store/gameStore";
import { parseSocketMessage, type SocketMessage } from "./socketSchemas";
import type Phaser from "phaser";

/**
 * Narrow context interface for socket dispatch.
 * Contains only the methods needed by handlers, not a kitchen-sink of scene properties.
 */
export interface SocketDispatchContext {
  // Time-related
  getServerTimeOffset(): number;
  setServerTimeOffset(offset: number): void;
  linear(a: number, b: number, t: number): number;
  
  // Player state
  getSelfId(): number | undefined;
  onSelfAppearance?(appearance: any): void;
  
  // Health
  health: number;
  maxHealth: number;
  updateHealthBar?(): void;
  
  // Player reference
  player?: Phaser.Physics.Arcade.Sprite;
  
  // Audio
  audioManager?: {
    playShipHitSound?(): void;
    playDeathSound?(): void;
    playLevelUpFanfare?(): void;
  };
  
  // Camera
  cameras?: {
    main?: {
      shake?(duration: number, intensity: number): void;
    };
  };
  
  // Time management
  time?: {
    now?: number;
    delayedCall?(delay: number, callback: () => void): void;
  };
  
  // Level-up
  triggerLevelUpEffects?(celebration: { level: number; previousLevel: number }): void;
  
  // Teleport effects
  playTeleportOutEffect?(x: number, y: number): void;
  playTeleportInEffect?(x: number, y: number): void;
  
  // Invulnerability
  isInvulnerable?(): boolean;
  invulnerableUntil?: number;
  
  // World sync
  applySectorInfo(sector: any): void;
  syncWorld(world: any): void;
  
  // Presence
  otherPlayers: Map<
    number,
    {
      sprite: any;
      nameText: any;
      healthBar: any;
      lastFiringAt: number;
      huntedExpiresAt?: number;
    }
  >;
  remoteSnapshots: Map<number, unknown[]>;
  upsertRemotePlayer(entry: any): void;
  queueRemoteSnapshot(entry: any): void;
  
  // Damage
  applyPlayerDamage?(amount: number, damagePlayerAction: (amount: number) => void): void;
  lastDamageAt?: number;
  
  // Game objects
  add?: Phaser.GameObjects.GameObjectFactory;
  tweens?: Phaser.Tweens.TweenManager;
  levelUpEmitters?: any[];
  
  // Sector state
  currentSectorId?: string | null;
  appliedServerPosition: boolean;
  
  // Shot result tracking
  lastCorrectiveShotByAttacker: Map<number, number>;
  lastRemoteLaserByShooter: Map<number, any>;
  spawnCorrectiveLaser(attackerX: number, attackerY: number, userId: number): void;
}

/**
 * Central socket message dispatch with single parse and switch.
 * All handlers receive a consistent, narrow context.
 */
export function socketDispatch(
  payload: Record<string, unknown>,
  context: SocketDispatchContext
): void {
  // Single parse - validate once here
  const msg = parseSocketMessage(payload, (err) => {
    if (
      typeof process !== "undefined" &&
      process.env.NODE_ENV === "development"
    ) {
      console.warn("[Socket] Invalid message:", err.flatten());
    }
  });
  
  if (!msg) return;
  
  // Single switch - delegate to handlers with typed context
  switch (msg.type) {
    case "presence":
      handlePresenceMessage(msg, context);
      break;
    case "world":
      handleWorldMessage(msg, context);
      break;
    case "self":
      handleSelfMessage(msg, context);
      break;
    case "death":
      handleDeathMessage(msg, context);
      break;
    case "player_update":
      handlePlayerUpdateMessage(msg, context);
      break;
    case "teleport_complete":
      handleTeleportCompleteMessage(msg, context);
      break;
    case "exit_ready":
      handleExitReadyMessage(msg, context);
      break;
    case "sector_kill_flash":
      handleSectorKillFlashMessage(msg, context);
      break;
    case "player_shot_result":
      handlePlayerShotResultMessage(msg, context);
      break;
    case "quest_progress":
      handleQuestProgressMessage(msg, context);
      break;
  }
}

/**
 * Handler for 'presence' messages
 */
function handlePresenceMessage(
  msg: Extract<SocketMessage, { type: "presence" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "presence") return;
  
  const nextOffset = context.linear(
    context.getServerTimeOffset(),
    msg.serverTime ?? Date.now() - Date.now(),
    0.1
  );
  context.setServerTimeOffset(nextOffset);
  
  const selfId = context.getSelfId();
  const players = msg.players;
  const seen = new Set<number>();
  
  // Update or add remote players
  for (const entry of players) {
    seen.add(entry.userId);
    const selfEntry = entry.userId === selfId;
    
    if (selfEntry) {
      if (entry.invulnerableUntil && context.invulnerableUntil !== undefined) {
        context.invulnerableUntil = entry.invulnerableUntil;
      }
      if (context.onSelfAppearance && entry.shipChoice) {
        context.onSelfAppearance({
          shipChoice: entry.shipChoice,
        });
      }
      continue;
    }
    
    let remote = context.otherPlayers.get(entry.userId);
    if (!remote) {
      remote = {
        sprite: null,
        nameText: null,
        healthBar: null,
        lastFiringAt: 0,
        huntedExpiresAt: entry.huntedExpiresAt ?? undefined,
      };
    }
    
    context.upsertRemotePlayer(entry);
    context.queueRemoteSnapshot(entry);
  }
  
  // Clean up players who are no longer present
  const e = context.otherPlayers.entries();
  for (const [userId, remote] of e) {
    if (!seen.has(userId)) {
      context.otherPlayers.delete(userId);
      context.remoteSnapshots.delete(userId);
    }
  }
}

/**
 * Handler for 'world' messages
 */
function handleWorldMessage(
  msg: Extract<SocketMessage, { type: "world" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "world") return;
  
  const nextOffset = context.linear(
    context.getServerTimeOffset(),
    msg.serverTime ?? Date.now() - Date.now(),
    0.1
  );
  context.setServerTimeOffset(nextOffset);
  
  if (msg.world.sector) {
    context.applySectorInfo(msg.world.sector);
  }
  context.syncWorld(msg.world);
}

/**
 * Handler for 'self' messages
 */
function handleSelfMessage(
  msg: Extract<SocketMessage, { type: "self" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "self") return;
  
  if (msg.invulnerableUntil !== undefined && context.invulnerableUntil !== undefined) {
    context.invulnerableUntil = msg.invulnerableUntil;
  }
  
  if (msg.posX !== undefined && context.player) {
    context.player.x = msg.posX;
  }
  if (msg.posY !== undefined && context.player) {
    context.player.y = msg.posY;
  }
  
  if (msg.vengeance && gameStore.getState().setVengeance) {
    gameStore.getState().setVengeance(msg.vengeance);
  }
  if (msg.hunted && gameStore.getState().setHunted) {
    gameStore.getState().setHunted(msg.hunted);
  }
}

/**
 * Handler for 'death' messages
 */
function handleDeathMessage(
  msg: Extract<SocketMessage, { type: "death" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "death") return;
  
  if (gameStore.getState().setDeathInfo) {
    gameStore.getState().setDeathInfo(msg.death);
  }
  
  if (context.isInvulnerable && context.isInvulnerable()) {
    return;
  }
  
  const now = Date.now();
  if (context.lastDamageAt && now - context.lastDamageAt < 200) {
    return;
  }
  context.lastDamageAt = now;
  
  if (context.applyPlayerDamage) {
    const damagePlayerAction = (amount: number) => {
      const newHealth = Math.max(0, context.health - amount);
      context.health = newHealth;
      if (context.updateHealthBar) {
        context.updateHealthBar();
      }
      if (newHealth <= 0 && context.cameras?.main?.shake) {
        context.cameras.main.shake(500, 0.03);
      }
    };
    
    const totalDamage = msg.death.lostExp > 0 ? 10000 : 0;
    context.applyPlayerDamage(totalDamage, damagePlayerAction);
  }
  
  if (context.audioManager?.playDeathSound) {
    context.audioManager.playDeathSound();
  }
}

/**
 * Handler for 'player_update' messages
 */
function handlePlayerUpdateMessage(
  msg: Extract<SocketMessage, { type: "player_update" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "player_update") return;
  
  const player = msg.player;
  const patch = {
    ...(player.level !== undefined && { level: player.level }),
    ...(player.exp !== undefined && { exp: player.exp }),
    ...(player.expToNext !== undefined && { expToNext: player.expToNext }),
    ...(player.maxHealth !== undefined && { maxHealth: player.maxHealth }),
    ...(player.damage !== undefined && { damage: player.damage }),
    ...(player.health !== undefined && { health: player.health }),
    ...(player.resources !== undefined && { resources: player.resources }),
  };
  
  if (Object.keys(patch).length > 0) {
    const previousLevel = gameStore.getState().player?.level || 1;
    gameStore.getState().applyPlayerUpdate(patch);
    
    if (
      player.level !== undefined &&
      player.level > previousLevel &&
      context.triggerLevelUpEffects
    ) {
      const celebration = {
        level: player.level,
        previousLevel,
      };
      context.triggerLevelUpEffects(celebration);
    }
  }
  
  if (player.posX !== undefined || player.posY !== undefined) {
    context.appliedServerPosition = true;
    if (context.player) {
      if (player.posX !== undefined) {
        context.player.x = player.posX;
      }
      if (player.posY !== undefined) {
        context.player.y = player.posY;
      }
    }
  }
}

/**
 * Handler for 'quest_progress' messages
 */
function handleQuestProgressMessage(
  msg: Extract<SocketMessage, { type: "quest_progress" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "quest_progress") return;
  
  const quest = msg.quest;
  
  if (quest && !msg.error) {
    const exp = quest.killsCompleted / quest.killsRequired;
    const tokens = (exp * quest.rewardExp * 0.05) + (quest.killsCompleted * 0.2);
    
    const currentSectorId = context.currentSectorId;
    const isForCurrentSector = currentSectorId ? currentSectorId === quest.sectorId : true;
    
    if (isForCurrentSector) {
      const sectorAvailable = msg.available !== undefined ? msg.available : true;
      
      const sectorQuestInfo = {
        sectorId: quest.sectorId,
        sectorName: quest.sectorName || "",
        available: sectorAvailable,
        completedAt: msg.completedAt || null,
        timeUntilReset: msg.timeUntilReset || null,
      };
      
      gameStore.getState().setCurrentSectorQuestInfo(sectorQuestInfo);
    }
  } else if (msg.error) {
    console.error("[Quest] Error:", msg.error);
  }
}

/**
 * Handler for 'teleport_complete' messages
 */
function handleTeleportCompleteMessage(
  msg: Extract<SocketMessage, { type: "teleport_complete" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "teleport_complete") return;
  
  const x = msg.x ?? context.player?.x ?? 0;
  const y = msg.y ?? context.player?.y ?? 0;
  
  const oldX = context.player?.x ?? 0;
  const oldY = context.player?.y ?? 0;
  
  if (context.playTeleportOutEffect) {
    context.playTeleportOutEffect(oldX, oldY);
  }
  
  if (context.playTeleportInEffect) {
    context.playTeleportInEffect(x, y);
  }
}

/**
 * Handler for 'exit_ready' messages
 */
function handleExitReadyMessage(
  msg: Extract<SocketMessage, { type: "exit_ready" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "exit_ready") return;
  
  gameStore.getState().onExitRequestSent();
}

/**
 * Handler for 'sector_kill_flash' messages
 */
function handleSectorKillFlashMessage(
  msg: Extract<SocketMessage, { type: "sector_kill_flash" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "sector_kill_flash") return;
  
  const killerName = msg.killerName || "Unknown";
  const victimName = msg.victimName || "Unknown";
  
  if (gameStore.getState().setSectorKillFlash) {
    gameStore.getState().setSectorKillFlash({ killerName, victimName });
  }
}

/**
 * Handler for 'player_shot_result' messages
 */
function handlePlayerShotResultMessage(
  msg: Extract<SocketMessage, { type: "player_shot_result" }>,
  context: SocketDispatchContext
): void {
  if (msg.type !== "player_shot_result") return;
  
  const myUserId = context.getSelfId();
  const victimUserId = msg.victimUserId;
  const attackerUserId = msg.attackerUserId;
  const attackerX = msg.attackerX ?? 0;
  const attackerY = msg.attackerY ?? 0;
  
  if (myUserId && victimUserId === myUserId && attackerUserId) {
    if (context.lastCorrectiveShotByAttacker) {
      context.lastCorrectiveShotByAttacker.set(attackerUserId, Date.now());
    }
    
    const wrongLaser = context.lastRemoteLaserByShooter?.get(attackerUserId);
    if (wrongLaser) {
      wrongLaser.destroy();
      context.lastRemoteLaserByShooter?.delete(attackerUserId);
    }
    
    if (context.spawnCorrectiveLaser) {
      context.spawnCorrectiveLaser(attackerX, attackerY, attackerUserId);
    }
  }
}
