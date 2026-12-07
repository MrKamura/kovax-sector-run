import {
  ENEMY_SPEED,
  ENEMY_VISION_RANGE,
  ENEMY_ROAM_RADIUS,
  GRAVITY_PIT_SLOW,
  SAFE_ZONE_EXIT_IMMUNITY_MS,
  VENGEANCE_HUNTED_PUSH_INTERVAL_MS,
} from "../config/constants";
import { randBetween } from "./utils";
import { SectorService } from "./sector.service";
import { PresenceService } from "./presence.service";
import { BroadcastService } from "./broadcast.service";
import { PlayerService } from "./player.service";
import { normalizeMonsterChoice, getMonsterProgressEntry } from "./utils";
import { DbService } from "./db.service";
import type { MonsterProgressEntry } from "../models";

export interface WorldTickState {
  lastWorldTick: number;
  lastVengeanceHuntedPushByUser: Map<number, number>;
  lastQuestResetDate: string | null;
}

export interface WorldTickServices {
  sectorService: SectorService;
  presence: PresenceService;
  broadcast: BroadcastService;
  player: PlayerService;
  db: DbService;
  quest?: import("./quest.service").QuestService;
}

export function createWorldTickState(): WorldTickState {
  return {
    lastWorldTick: Date.now(),
    lastVengeanceHuntedPushByUser: new Map(),
    lastQuestResetDate: null,
  };
}

function sendSelfUpdateToPresence(
  presence: PresenceService,
  userId: number,
  payload: Record<string, unknown>
): void {
  const sockets = presence.getSockets(userId);
  if (!sockets) return;
  const message = JSON.stringify({ type: "self", ...payload });
  for (const socket of sockets) {
    if (socket.readyState === 1) socket.send(message);
  }
}

async function persistHealthForTick(
  db: DbService,
  userId: number,
  next: number,
  shipChoice: string | null | undefined
): Promise<void> {
  try {
    const player = await db.getPlayerByUserId(userId);
    const progress = (player?.monsterProgress as Record<string, unknown>) || {};
    const key = normalizeMonsterChoice(shipChoice);
    const stored = getMonsterProgressEntry(progress, key) || {};
    const nextProgress = {
      ...progress,
      [key]: { ...stored, health: next },
    };
    await db.updatePlayer(userId, {
      health: next,
      lastHealthAt: new Date(),
      monsterProgress: nextProgress as Record<string, MonsterProgressEntry>,
    });
  } catch {
    // ignore
  }
}

export function runWorldTick(services: WorldTickServices, state: WorldTickState): void {
  const { sectorService, presence, broadcast, db, quest } = services;
  try {
    if (!sectorService?.sectors) return;

    const now = Date.now();
    const dt = Math.min((now - state.lastWorldTick) / 1000, 0.2);
    state.lastWorldTick = now;

    // Проверяем, наступила ли полночь для сброса квестов (по Москве)
    if (quest) {
      const now = new Date();
      const moscowOffsetMin = 180; // Москва = UTC+3
      const mskDate = new Date(now.getTime() + moscowOffsetMin * 60000);
      const currentDateString = mskDate.toISOString().split("T")[0]; // YYYY-MM-DD
      
      // Сбрасываем квесты в 00:00 по Москве (проверяем изменение даты)
      if (state.lastQuestResetDate !== currentDateString) {
        const currentHour = mskDate.getUTCHours();
        const currentMinute = mskDate.getUTCMinutes();
        
        // Сбрасываем только если прошла полночь (00:00-00:59 по Москве)
        if (currentHour === 0 && currentMinute < 60) {
          void quest.resetExpiredQuests();
          state.lastQuestResetDate = currentDateString;
        }
      }
    }

    for (const sector of sectorService.sectors.values()) {
      sectorService.ensureWorldPopulationForSector(sector);
      sectorService.ensureBlackHole(sector);
      sectorService.ensureSafeZoneForSector(sector);

      if (Array.isArray(sector.world.gravityPits)) {
        sector.world.gravityPits = sector.world.gravityPits.filter((p) => p.expiresAt > now);
      }

      for (const enemy of sector.world.enemies.values()) {
        let target: { dx: number; dy: number; dist: number } | null = null;
        let nearestDist = Infinity;
        
        // In white sector (level 1), enemies only attack if aggroed
        const isPassiveSector = sector.level === 1;
        
        for (const entry of presence.presence.values()) {
          if (entry.isDead || entry.sectorId !== sector.id) continue;
          if (entry.invulnerableUntil && entry.invulnerableUntil > now) continue;
          if (sectorService.isInsideSafeZone(sector.world.safeZone, entry.x, entry.y))
            continue;
          
          // Skip non-aggroed enemies in passive sectors
          if (isPassiveSector && !enemy.aggroed) continue;
          
          const dx = entry.x - enemy.x;
          const dy = entry.y - enemy.y;
          const dist = Math.hypot(dx, dy);
          if (dist < nearestDist && dist <= ENEMY_VISION_RANGE) {
            nearestDist = dist;
            target = { dx, dy, dist };
          }
        }
        const inGravityPit = sectorService.isInsideAnyGravityPit(
          sector.world.gravityPits,
          enemy.x,
          enemy.y
        );
        const enemySpeedMult = inGravityPit ? GRAVITY_PIT_SLOW : 1;
        if (target) {
          const nx = target.dx / (target.dist || 1);
          const ny = target.dy / (target.dist || 1);
          enemy.x += nx * ENEMY_SPEED * enemySpeedMult * dt;
          enemy.y += ny * ENEMY_SPEED * enemySpeedMult * dt;
          enemy.rotation = Math.atan2(ny, nx) + Math.PI / 2;
        } else {
          const nowMs = Date.now();
          const dx = enemy.roamTargetX - enemy.x;
          const dy = enemy.roamTargetY - enemy.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 100 || nowMs >= enemy.nextRoamAt) {
            const angle = randBetween(0, Math.PI * 2);
            const dist = randBetween(ENEMY_ROAM_RADIUS * 0.2, ENEMY_ROAM_RADIUS);
            enemy.roamTargetX = Math.min(
              sector.config.width - 80,
              Math.max(80, enemy.spawnX + Math.cos(angle) * dist)
            );
            enemy.roamTargetY = Math.min(
              sector.config.height - 80,
              Math.max(80, enemy.spawnY + Math.sin(angle) * dist)
            );
            enemy.nextRoamAt = nowMs + 1800;
          } else {
            const dist = Math.sqrt(distSq) || 1;
            const nx = dx / dist;
            const ny = dy / dist;
            enemy.x += nx * ENEMY_SPEED * 0.5 * enemySpeedMult * dt;
            enemy.y += ny * ENEMY_SPEED * 0.5 * enemySpeedMult * dt;
            enemy.rotation = Math.atan2(ny, nx) + Math.PI / 2;
          }
        }
        enemy.x = Math.min(sector.config.width - 80, Math.max(80, enemy.x));
        enemy.y = Math.min(sector.config.height - 80, Math.max(80, enemy.y));
        enemy.updatedAt = now;
      }

      const zone = sector.world.safeZone;
      if (zone && zone.expiresAt > now) {
        for (const entry of presence.presence.values()) {
          if (entry.isDead || entry.sectorId !== sector.id) continue;
          const wasInSafeZone = entry.wasInSafeZone ?? false;
          const isInSafeZone = sectorService.isInsideSafeZone(zone, entry.x, entry.y);
          if (wasInSafeZone && !isInSafeZone) {
            entry.invulnerableUntil = now + SAFE_ZONE_EXIT_IMMUNITY_MS;
            entry.updatedAt = now;
            presence.setEntry(entry.userId, entry);
            sendSelfUpdateToPresence(presence, entry.userId, {
              invulnerableUntil: entry.invulnerableUntil,
            });
          }
          entry.wasInSafeZone = isInSafeZone;
          if (!isInSafeZone) continue;
          const last = Number(entry.lastSafeZoneRegenAt ?? 0) || 0;
          if (now - last < 1000) continue;
          entry.lastSafeZoneRegenAt = now;
          if (Number(entry.health ?? 0) <= 0) continue;
          const maxHealth = Number(entry.maxHealth ?? 0) || 0;
          if (maxHealth <= 0) continue;
          const current = Number(entry.health) || 0;
          if (current >= maxHealth) continue;
          const heal = 4;
          const next = Math.min(maxHealth, current + heal);
          entry.health = next;
          entry.updatedAt = now;
          presence.setEntry(entry.userId, entry);
          void persistHealthForTick(db, entry.userId, next, entry.shipChoice);
        }
      } else {
        for (const entry of presence.presence.values()) {
          if (entry.sectorId === sector.id) entry.wasInSafeZone = false;
        }
      }

      // Healing skill: strong health regen while effect is active
      const HEALING_REGEN_PER_SEC = 25;
      for (const entry of presence.presence.values()) {
        if (entry.isDead || entry.sectorId !== sector.id) continue;
        if (!entry.healingExpiresAt || entry.healingExpiresAt <= now) continue;
        const last = Number(entry.lastHealingRegenAt ?? 0) || 0;
        if (now - last < 1000) continue;
        entry.lastHealingRegenAt = now;
        const maxHealth = Number(entry.maxHealth ?? 0) || 0;
        if (maxHealth <= 0) continue;
        const current = Number(entry.health) || 0;
        if (current >= maxHealth) continue;
        const heal = Math.min(HEALING_REGEN_PER_SEC, maxHealth - current);
        const next = current + heal;
        entry.health = next;
        entry.updatedAt = now;
        presence.setEntry(entry.userId, entry);
        broadcast.sendPlayerUpdate(entry.userId, { health: next });
        void persistHealthForTick(db, entry.userId, next, entry.shipChoice);
      }

      // Energy regeneration: slow passive regen (0.5 energy/sec)
      // Note: Energy is stored in DB player.resources.scrap, not in presence
      // Regeneration happens via consumeEnergy with negative amount (hack)
      const ENERGY_REGEN_PER_SEC = 0.5;
      for (const entry of presence.presence.values()) {
        if (entry.isDead || entry.sectorId !== sector.id) continue;
        const last = Number(entry.lastEnergyRegenAt ?? 0) || 0;
        if (now - last < 1000) continue;
        entry.lastEnergyRegenAt = now;
        
        // Async regen via player service (fire and forget)
        void regenEnergyForPlayer(db, entry.userId, ENERGY_REGEN_PER_SEC);
      }

      for (const entry of presence.presence.values()) {
        if (entry.isDead || entry.sectorId !== sector.id) continue;
        const pits = sector.world.gravityPits || [];
        let insidePitNotOwned = false;
        for (const pit of pits) {
          if (pit.expiresAt <= now) continue;
          if (pit.ownerUserId === entry.userId) continue;
          if (sectorService.isInsideGravityPit(pit, entry.x, entry.y)) {
            insidePitNotOwned = true;
            break;
          }
        }
        entry.movementSpeedMultiplier = insidePitNotOwned ? GRAVITY_PIT_SLOW : 1;
      }

      // Inline world broadcast using passed sectorService/presence (BroadcastService may have undefined injected deps)
      const worldPayload = JSON.stringify({
        type: "world",
        serverTime: Date.now(),
        world: sectorService.getWorldSnapshot(sector),
      });
      for (const sockets of presence.clients.values()) {
        for (const socket of sockets) {
          if (socket.readyState === 1 && socket.sectorId === sector.id) socket.send(worldPayload);
        }
      }
    }

    for (const entry of presence.presence.values()) {
      const lastPush = state.lastVengeanceHuntedPushByUser.get(entry.userId) ?? 0;
      const shouldPush = now - lastPush >= VENGEANCE_HUNTED_PUSH_INTERVAL_MS;
      if (entry.vengeanceExpiresAt && entry.vengeanceTargetUserId) {
        if (entry.vengeanceExpiresAt <= now) {
          entry.vengeanceTargetUserId = undefined;
          entry.vengeanceExpiresAt = undefined;
          entry.updatedAt = now;
          presence.setEntry(entry.userId, entry);
          sendSelfUpdateToPresence(presence, entry.userId, { vengeance: null });
          state.lastVengeanceHuntedPushByUser.delete(entry.userId);
        } else if (shouldPush) {
          const targetEntry = presence.getEntry(entry.vengeanceTargetUserId);
          const targetSector = targetEntry?.sectorId
            ? sectorService.sectors.get(targetEntry.sectorId)
            : null;
          sendSelfUpdateToPresence(presence, entry.userId, {
            vengeance: {
              targetUserId: entry.vengeanceTargetUserId,
              targetNickname: targetEntry?.nickname ?? `Пилот ${entry.vengeanceTargetUserId}`,
              expiresAt: entry.vengeanceExpiresAt,
              targetSectorId: targetEntry?.sectorId ?? null,
              targetSectorName: targetSector?.name ?? null,
            },
          });
          state.lastVengeanceHuntedPushByUser.set(entry.userId, now);
        }
      } else if (entry.huntedExpiresAt && entry.huntedByUserId) {
        if (entry.huntedExpiresAt <= now) {
          entry.huntedByUserId = undefined;
          entry.huntedExpiresAt = undefined;
          entry.updatedAt = now;
          presence.setEntry(entry.userId, entry);
          sendSelfUpdateToPresence(presence, entry.userId, { hunted: null });
          state.lastVengeanceHuntedPushByUser.delete(entry.userId);
        } else if (shouldPush) {
          const hunterEntry = presence.getEntry(entry.huntedByUserId);
          sendSelfUpdateToPresence(presence, entry.userId, {
            hunted: {
              hunterUserId: entry.huntedByUserId,
              hunterNickname: hunterEntry?.nickname ?? `Пилот ${entry.huntedByUserId}`,
              expiresAt: entry.huntedExpiresAt,
            },
          });
          state.lastVengeanceHuntedPushByUser.set(entry.userId, now);
        }
      }
    }
  } catch (err) {
    console.error("World tick error:", err);
  }
}

/** Regenerate energy for a player (passive regen). */
async function regenEnergyForPlayer(db: DbService, userId: number, amount: number): Promise<void> {
  try {
    const player = await db.getPlayerByUserId(userId);
    if (!player) return;
    
    const resources = { ...player.resources };
    const level = player.level ?? 1;
    const maxEnergy = 10 + Math.floor(Math.max(0, level - 1) / 3);
    
    if (resources.scrap >= maxEnergy) return;
    
    resources.scrap = Math.min(maxEnergy, resources.scrap + amount);
    await db.updatePlayer(userId, { resources });
  } catch (err) {
    // Silent fail for regen
  }
}

