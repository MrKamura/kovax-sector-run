import type { ResolvedUser } from "../db.service";
import { CombatHandlerPorts } from "./types";
import {
  randInt,
  playerStatsForLevel,
  normalizeMonsterChoice,
  getMonsterProgressEntry,
} from "../utils";
import {
  VENGEANCE_DURATION_MS,
  VENGEANCE_DAMAGE_MULT,
  FURY_DAMAGE_MULT,
  DEATH_PENALTY_BASE_PERCENT_MIN,
  DEATH_PENALTY_BASE_PERCENT_MAX,
  PVP_DEATH_PENALTY_PERCENT_BY_GRADE,
  PVP_DEATH_PENALTY_EXTRA_MULT,
} from "../../config/constants";
import { refreshPresenceAppearance } from "../appearance.util";

/**
 * PvP combat handler — handles player_hit message type.
 * Extracted from CombatHandler (WS6B mechanical split).
 */
export class CombatPvpHandler {
  private readonly services: CombatHandlerPorts;

  constructor(services: CombatHandlerPorts) {
    this.services = services;
  }

  async handlePlayerHit(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: CombatHandlerPorts
  ): Promise<void> {
    const targetUserId = Number(message.targetUserId);
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) return;
    const attacker = services.presence.getEntry(user.id);
    const victim = services.presence.getEntry(targetUserId);
    if (!attacker || !victim) return;
    if (attacker.isDead || victim.isDead) return;
    if (!attacker.sectorId || attacker.sectorId !== victim.sectorId) return;
    const sector = services.sectorService.sectors.get(attacker.sectorId);
    if (sector?.world.safeZone) {
      if (
        services.sectorService.isInsideSafeZone(sector.world.safeZone, attacker.x, attacker.y) ||
        services.sectorService.isInsideSafeZone(sector.world.safeZone, victim.x, victim.y)
      )
        return;
    }
    const now = Date.now();
    if (victim.invulnerableUntil && victim.invulnerableUntil > now) return;
    const requestedDamage = Math.max(0, Number(message.damage || 0));
    const maxDamage = playerStatsForLevel(attacker.level || 1, attacker.shipChoice).damage;
    const continuousLaser = Boolean(message.continuousLaser);
    const damageCap = continuousLaser ? maxDamage * 3 : maxDamage;
    let damage = Math.min(requestedDamage || 0, damageCap);
    if (attacker.furyExpiresAt && attacker.furyExpiresAt > now) {
      damage = Math.round(damage * (attacker.furyDamageMult ?? FURY_DAMAGE_MULT));
    }
    if (attacker.vengeanceTargetUserId === targetUserId && attacker.vengeanceExpiresAt && attacker.vengeanceExpiresAt > now) {
      damage = Math.round(damage * VENGEANCE_DAMAGE_MULT);
    }
    if (!damage) return;

    const victimRow = await services.db.getPlayerByUserId(targetUserId);
    if (!victimRow) return;
    const storedHealth = Number(victimRow.health);
    const currentHealth = Number.isFinite(storedHealth) ? storedHealth : Number(victim.health || 0);
    const victimInFury = victim.furyExpiresAt && victim.furyExpiresAt > now;
    const minHealth = victimInFury ? 1 : 0;
    const nextHealth = Math.max(minHealth, currentHealth - damage);

    let resources = victimRow.resources || { scrap: 0, tokens: 0 };
    const tokens = Number(resources.tokens ?? 0) || 0;
    let exp = Number(victimRow.exp ?? 0) || 0;
    const progress = victimRow.monsterProgress || {};
    const victimMonsterKey = normalizeMonsterChoice(victim.shipChoice);
    const storedProgress = getMonsterProgressEntry(progress, victimMonsterKey) || {};
    const nextProgress = {
      ...progress,
      [victimMonsterKey]: { ...storedProgress, exp, health: nextHealth },
    };

    let death: { lostTokens: number; lostExp: number; expPercent?: number; tokenPercent?: number; killedBy: string; killedByUserId: number } | null = null;
    const diedNow = currentHealth > 0 && nextHealth === 0;
    if (diedNow) {
      const sectorGrade = sector?.grade ?? 1;
      const basePercent = randInt(DEATH_PENALTY_BASE_PERCENT_MIN, DEATH_PENALTY_BASE_PERCENT_MAX);
      const sectorPercent = PVP_DEATH_PENALTY_PERCENT_BY_GRADE[sectorGrade] ?? PVP_DEATH_PENALTY_PERCENT_BY_GRADE[1];
      const penaltyPercent = Math.min(100, Math.floor((basePercent + sectorPercent) * PVP_DEATH_PENALTY_EXTRA_MULT));
      const percent = Math.max(0, Math.min(100, penaltyPercent)) / 100;
      let lostTokens = Math.floor(tokens * percent);
      let lostExp = Math.floor(exp * percent);
      if (tokens > 0 && lostTokens === 0) lostTokens = 1;
      if (exp > 0 && lostExp === 0) lostExp = 1;
      resources = { ...resources, tokens: Math.max(0, tokens - lostTokens) };
      exp = Math.max(0, exp - lostExp);
      death = {
        lostTokens,
        lostExp,
        expPercent: penaltyPercent,
        tokenPercent: penaltyPercent,
        killedBy: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
        killedByUserId: user.id,
      };
      services.broadcast.broadcastToSector(
        attacker.sectorId,
        {
          type: "sector_kill_flash",
          killerName: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
          victimName: victim.nickname ?? `Пилот ${targetUserId}`,
        },
        services.presence
      );
      try {
        const chatEntry = {
          id: `${Date.now()}-pvp-${user.id}-${targetUserId}`,
          userId: user.id,
          nickname: "Система",
          text: `${death.killedBy} убил ${victim.nickname ?? `Пилот ${targetUserId}`}.`,
          createdAt: Date.now(),
        };
        await services.chat.persistChatMessage(chatEntry as Parameters<typeof services.chat.persistChatMessage>[0], "global", "", services.db);
        services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
      } catch {
        // ignore
      }
      // Турнир: PvP убийство и месть
      if (services.tournament) {
        void services.tournament.recordPvpKill(user.id, victim?.level ?? 1).then(() =>
          refreshPresenceAppearance(services, user.id)
        );
        if (attacker.vengeanceTargetUserId === targetUserId && attacker.vengeanceExpiresAt && attacker.vengeanceExpiresAt > now) {
          void services.tournament.recordRevengeKill(user.id);
        }
        if (death) void services.tournament.recordDeath(targetUserId, true);
      }
      // Отслеживаем убийство игрока для PvP квеста убийцы
      if (attacker?.sectorId) {
        try {
          const pvpQuestProgress = await services.quest.incrementPvpKills(user.id, attacker.sectorId);
          if (pvpQuestProgress) {
            // Добавляем название сектора
            const sector = services.sectorService.sectors.get(attacker.sectorId);
            const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
            const pvpQuestProgressWithName = { ...pvpQuestProgress, sectorName };
            // Отправляем обновление прогресса PvP квеста
            const sockets = services.presence.getSockets(user.id);
            if (sockets) {
              const payload = JSON.stringify({
                type: "quest_progress",
                quest: pvpQuestProgressWithName,
              });
              for (const s of sockets) {
                if (s.readyState === 1) {
                  try {
                    s.send(payload);
                  } catch {
                    // ignore
                  }
                }
              }
            }

            // Если PvP квест выполнен, выдаем награду и убираем флаг hasPvpQuest
            if (pvpQuestProgress.completedAt && pvpQuestProgress.killsCompleted >= pvpQuestProgress.killsRequired) {
              // Убираем флаг hasPvpQuest при завершении квеста
              if (attacker.hasPvpQuest) {
                attacker.hasPvpQuest = false;
                services.presence.setEntry(user.id, attacker);
                services.broadcast.broadcastPresence(attacker.sectorId, services.presence);
              }
              const reward = await services.quest.completeQuest(pvpQuestProgress.id, user.id, attacker.sectorId, attacker.shipChoice);
              if (reward) {
                // Выдаем опыт
                if (reward.exp) {
                  const progress = await services.player.awardPlayerExp(
                    user.id,
                    reward.exp,
                    attacker.shipChoice,
                    services.db
                  );
                  if (progress) {
                    services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                  }
                }
                // Обновляем ресурсы
                const player = await services.db.getPlayerByUserId(user.id);
                if (player) {
                  services.broadcast.sendPlayerUpdate(
                    user.id,
                    { resources: player.resources },
                    services.presence
                  );
                }
                
                // Отправляем сообщение о завершении PvP квеста
                try {
                  const nickname = attacker?.nickname ?? "Игрок";
                  const sector = services.sectorService.sectors.get(attacker.sectorId || "");
                  const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                  const chatEntry = {
                    id: `quest-pvp-${Date.now()}-${user.id}`,
                    userId: user.id,
                    nickname: "Система",
                    text: `${nickname} выполнил PvP квест в ${sectorName}! Награда: +${reward.exp} опыта, +${reward.tokens} токенов.`,
                    createdAt: Date.now(),
                  };
                  await services.chat.persistChatMessage(chatEntry as Parameters<typeof services.chat.persistChatMessage>[0], "global", "", services.db);
                  services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                } catch {
                  // ignore
                }
              }
            }
          }
        } catch (err) {
          console.error("Failed to update PvP quest progress:", err);
        }
      }

      // Проваливаем PvP квест убитого игрока (если он был в PvP квесте)
      if (victim?.sectorId) {
        try {
          await services.quest.failPvpQuest(targetUserId, victim.sectorId);
          // Убираем флаг hasPvpQuest при провале квеста
          if (victim.hasPvpQuest) {
            victim.hasPvpQuest = false;
            services.presence.setEntry(targetUserId, victim);
            services.broadcast.broadcastPresence(victim.sectorId, services.presence);
          }
          // Отправляем сообщение о провале квеста
          const sector = services.sectorService.sectors.get(victim.sectorId);
          const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
          const chatEntry = {
            id: `quest-pvp-failed-${Date.now()}-${targetUserId}`,
            userId: targetUserId,
            nickname: "Система",
            text: `${victim.nickname ?? `Пилот ${targetUserId}`}, PvP квест провален в ${sectorName}. Попробуйте еще раз!`,
            createdAt: Date.now(),
          };
          await services.chat.persistChatMessage(chatEntry as Parameters<typeof services.chat.persistChatMessage>[0], "global", "", services.db);
          services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
        } catch (err) {
          console.error("Failed to fail PvP quest:", err);
        }
      }

      try {
        if (lostTokens > 0) {
          const killerRow = await services.db.getPlayerByUserId(user.id);
          const rawKiller = killerRow?.resources;
          const killerResources = {
            scrap: Number(rawKiller?.scrap ?? 0) || 0,
            tokens: (Number(rawKiller?.tokens ?? 0) || 0) + lostTokens,
          };
          await services.db.updatePlayer(user.id, { resources: killerResources });
          services.broadcast.sendPlayerUpdate(user.id, { resources: killerResources }, services.presence);
        }
        if (lostExp > 0) {
          const progress = await services.player.awardPlayerExp(user.id, lostExp, attacker.shipChoice, services.db);
          if (progress) {
            services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
            attacker.level = progress.level;
            attacker.maxHealth = progress.maxHealth;
            if (typeof progress.health === "number") attacker.health = progress.health;
            services.presence.setEntry(user.id, attacker);
            if (progress.previousLevel != null && progress.level > progress.previousLevel) {
              void refreshPresenceAppearance(services, user.id);
              try {
                const chatEntry = {
                  id: `level-${Date.now()}-${user.id}-pvp`,
                  userId: user.id,
                  nickname: "Система",
                  text: `${attacker.nickname ?? "Игрок"} достиг уровня ${progress.level}.`,
                  createdAt: Date.now(),
                };
                await services.chat.persistChatMessage(chatEntry as Parameters<typeof services.chat.persistChatMessage>[0], "global", "", services.db);
                services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
              } catch {
                // ignore
              }
            }
          }
        }
      } catch (err) {
        console.error("Failed to award PvP rewards:", err);
      }
      victim.isDead = true;
    }

    try {
      const updateResources = {
        scrap: Number(resources.scrap ?? 0) || 0,
        tokens: Number(resources.tokens ?? 0) || 0,
      };
      await services.db.updatePlayer(targetUserId, {
        health: nextHealth,
        lastHealthAt: new Date(),
        exp,
        resources: updateResources,
        monsterProgress: nextProgress,
      });
    } catch (err) {
      console.error("Failed to persist PvP damage:", err);
    }

    victim.health = nextHealth;
    victim.updatedAt = Date.now();
    if (death) {
      if (attacker.vengeanceTargetUserId === targetUserId) {
        attacker.vengeanceTargetUserId = undefined;
        attacker.vengeanceExpiresAt = undefined;
        attacker.updatedAt = Date.now();
        services.presence.setEntry(user.id, attacker);
        services.broadcast.sendSelfUpdate(user.id, { vengeance: null }, services.presence);
      }
      if (victim.huntedByUserId === user.id) {
        victim.huntedByUserId = undefined;
        victim.huntedExpiresAt = undefined;
        services.broadcast.sendSelfUpdate(targetUserId, { hunted: null }, services.presence);
      } else {
        victim.huntedByUserId = user.id;
        victim.huntedExpiresAt = Date.now() + VENGEANCE_DURATION_MS;
      }
    }
    services.presence.setEntry(targetUserId, victim);
    services.broadcast.broadcastPresence(attacker.sectorId, services.presence);
    services.broadcast.sendPlayerUpdate(targetUserId, { health: nextHealth, exp, resources }, services.presence);
    services.broadcast.broadcastToSector(
      attacker.sectorId,
      {
        type: "player_shot_result",
        attackerUserId: user.id,
        victimUserId: targetUserId,
        attackerX: attacker.x,
        attackerY: attacker.y,
      },
      services.presence
    );
    if (death) {
      services.broadcast.sendDeathUpdate(targetUserId, death, services.presence);
      if (victim.huntedByUserId != null && victim.huntedExpiresAt != null) {
        const huntedPayload = {
          hunted: {
            hunterUserId: victim.huntedByUserId,
            hunterNickname: attacker.nickname ?? user.nickname ?? `Пилот ${user.id}`,
            expiresAt: victim.huntedExpiresAt,
          },
        };
        services.broadcast.sendSelfUpdate(targetUserId, huntedPayload, services.presence);
      }
    }
  }
}