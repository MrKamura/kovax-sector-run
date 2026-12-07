import type { ResolvedUser } from "../db.service";
import type { PresenceEntry } from "../types";
import { CombatHandlerPorts } from "./types";
import {
  SPAWN_IMMUNITY_UNTIL_FIRST_ACTION,
  SPAWN_IMMUNITY_AFTER_ACTION_MS,
  FURY_DAMAGE_MULT,
  ENEMY_RESPAWN_MS,
  PICKUP_RESPAWN_MS,
} from "../../config/constants";
import {
  playerStatsForLevel,
  tokensForMobLevel,
} from "../utils";
import { refreshPresenceAppearance } from "../appearance.util";

/**
 * PvE combat handler — handles enemy_hit message type.
 * Extracted from CombatHandler (WS6B mechanical split).
 */
export class CombatPveHandler {
  private readonly services: CombatHandlerPorts;

  constructor(services: CombatHandlerPorts) {
    this.services = services;
  }

  private startSpawnImmunityIfNeeded(
    entry: PresenceEntry | undefined,
    userId: number,
    services: CombatHandlerPorts
  ): void {
    if (!entry || entry.invulnerableUntil < SPAWN_IMMUNITY_UNTIL_FIRST_ACTION) return;
    const now = Date.now();
    entry.invulnerableUntil = now + SPAWN_IMMUNITY_AFTER_ACTION_MS;
    services.presence.setEntry(userId, entry);
    services.broadcast.sendSelfUpdate(userId, { serverTime: now, invulnerableUntil: entry.invulnerableUntil }, services.presence);
  }

  async handleEnemyHit(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: CombatHandlerPorts
  ): Promise<void> {
    const enemyId = Number(message.enemyId);
    const requestedDamage = Math.max(0, Number(message.damage || 0));
    const presenceEntry = services.presence.getEntry(user.id);
    if (presenceEntry) this.startSpawnImmunityIfNeeded(presenceEntry, user.id, services);
    const level = presenceEntry?.level || 1;
    const maxDamage = playerStatsForLevel(level, presenceEntry?.shipChoice).damage;
    const continuousLaser = Boolean(message.continuousLaser);
    const damageCap = continuousLaser ? maxDamage * 3 : maxDamage;
    let damage = Math.min(requestedDamage || 0, damageCap);
    const now = Date.now();
    if (presenceEntry?.furyExpiresAt && presenceEntry.furyExpiresAt > now) {
      damage = Math.round(damage * (presenceEntry.furyDamageMult ?? FURY_DAMAGE_MULT));
    }
    const sector = presenceEntry ? services.sectorService.sectors.get(presenceEntry.sectorId) : null;
    if (!sector) return;
    const enemy = sector.world.enemies.get(enemyId);
    if (enemy && damage > 0) {
      // Mark enemy as aggroed when player attacks it
      enemy.aggroed = true;
      enemy.health = Math.max(0, enemy.health - damage);
      if (enemy.health <= 0) {
        sector.world.enemies.delete(enemyId);
        const playerIsDead = presenceEntry?.isDead ?? false;
        if (playerIsDead) {
          services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        } else {
          const expGain = Math.max(1, Math.floor((25 + enemy.level * 10) / 5));
          const tokenAmount = tokensForMobLevel(enemy.level);
          const tokenId = services.sectorService.spawnPickupPublic(
            sector,
            "tokens",
            enemy.x,
            enemy.y,
            tokenAmount
          );
          services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
          setTimeout(() => {
            if (sector.world.pickups.delete(tokenId)) {
              services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
            }
          }, PICKUP_RESPAWN_MS);
          try {
            const progress = await services.player.awardPlayerExp(user.id, expGain, presenceEntry?.shipChoice, services.db);
            if (progress) {
              services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
              if (presenceEntry) {
                presenceEntry.level = progress.level;
                presenceEntry.maxHealth = progress.maxHealth;
                if (typeof progress.health === "number") presenceEntry.health = progress.health;
              }
              if (progress.previousLevel != null && progress.level > progress.previousLevel) {
                void refreshPresenceAppearance(services, user.id);
                try {
                  const nickname = presenceEntry?.nickname ?? "Игрок";
                  const chatEntry = {
                    id: `level-${Date.now()}-${user.id}`,
                    userId: user.id,
                    nickname: "Система",
                    text: `${nickname} достиг уровня ${progress.level}.`,
                    createdAt: Date.now(),
                  };
                  await services.chat.persistChatMessage(chatEntry as Parameters<typeof services.chat.persistChatMessage>[0], "global", "", services.db);
                  services.broadcast.broadcastChat(chatEntry, "global", "", services.presence);
                } catch {
                  // ignore
                }
              }
            }
          } catch (err) {
            console.error("Failed to award exp:", err);
          }

          // Отслеживаем убийство моба для квеста и турнира
          if (presenceEntry?.sectorId) {
            try {
              if (services.tournament) void services.tournament.recordMobKill(user.id, enemy.level);
              // Phase 3: refresh archetype from kill metrics (throttled)
              if (presenceEntry) {
                const n = ((presenceEntry as { _mobKillAppearanceN?: number })._mobKillAppearanceN ?? 0) + 1;
                (presenceEntry as { _mobKillAppearanceN?: number })._mobKillAppearanceN = n;
                if (n === 1 || n % 5 === 0) {
                  void refreshPresenceAppearance(services, user.id);
                }
              }
              const questProgress = await services.quest.incrementKills(user.id, presenceEntry.sectorId);
              if (questProgress) {
                // Добавляем название сектора
                const sector = services.sectorService.sectors.get(presenceEntry.sectorId);
                const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                const questProgressWithName = { ...questProgress, sectorName };
                // Отправляем обновление прогресса квеста
                const sockets = services.presence.getSockets(user.id);
                if (sockets) {
                  const payload = JSON.stringify({
                    type: "quest_progress",
                    quest: questProgressWithName,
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
                
                // Если квест выполнен успешно, выдаем награду
                // Проверяем, что квест относится к текущему сектору игрока
                if (questProgress.completedAt && questProgress.killsCompleted >= questProgress.killsRequired) {
                  if (questProgress.sectorId !== presenceEntry.sectorId) {
                    console.warn(`[MessageHandler] Quest sector mismatch: quest.sectorId=${questProgress.sectorId}, player.sectorId=${presenceEntry.sectorId}`);
                    // Не выдаем награду за квест из другого сектора, продолжаем обработку
                  } else {
                    if (services.tournament) void services.tournament.recordQuestComplete(user.id);
                    let reward = await services.quest.completeQuest(questProgress.id, user.id, presenceEntry.sectorId, presenceEntry.shipChoice);
                    if (reward) {
                      // Получаем обновленный квест с completedAt для отправки клиенту
                      const completedQuest = await services.quest.getQuestById(questProgress.id);
                      
                      // Выдаем опыт
                      if (reward.exp) {
                        const progress = await services.player.awardPlayerExp(
                          user.id,
                          reward.exp,
                          presenceEntry.shipChoice,
                          services.db
                        );
                        if (progress) {
                          services.broadcast.sendPlayerUpdate(user.id, progress, services.presence);
                          if (presenceEntry) {
                            presenceEntry.level = progress.level;
                            presenceEntry.maxHealth = progress.maxHealth;
                            if (typeof progress.health === "number") presenceEntry.health = progress.health;
                          }
                        }
                      }
                      // Обновляем ресурсы (токены уже выданы в completeQuest)
                      const player = await services.db.getPlayerByUserId(user.id);
                      if (player) {
                        services.broadcast.sendPlayerUpdate(
                          user.id,
                          { resources: player.resources },
                          services.presence
                        );
                      }
                      
                      // Отправляем обновленный quest_progress с completedAt клиенту
                      if (completedQuest) {
                        // Добавляем название сектора
                        const sector = services.sectorService.sectors.get(presenceEntry.sectorId || "");
                        const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                        const completedQuestWithName = { ...completedQuest, sectorName };
                        const sockets = services.presence.getSockets(user.id);
                        if (sockets) {
                          const payload = JSON.stringify({
                            type: "quest_progress",
                            quest: completedQuestWithName,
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
                          // Отправляем полное обновление сектора (questInfo + activeQuests), чтобы клиент показал квест перечёркнутым и убрал из активных
                          const allActiveQuestsAfter = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                          const mobQuestInfoAfter = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                          const pvpQuestInfoAfter = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");
                          const sectorPayload = JSON.stringify({
                            type: "quest_progress",
                            quest: null,
                            sectorId: presenceEntry.sectorId,
                            sectorName: sectorName ?? "",
                            available: mobQuestInfoAfter.available || pvpQuestInfoAfter.available,
                            completedAt: mobQuestInfoAfter.completedAt ?? pvpQuestInfoAfter.completedAt ?? null,
                            timeUntilReset: mobQuestInfoAfter.timeUntilReset ?? pvpQuestInfoAfter.timeUntilReset ?? null,
                            questInfo: {
                              mob_kills: mobQuestInfoAfter,
                              pvp_kills: pvpQuestInfoAfter,
                            },
                            activeQuests: allActiveQuestsAfter.map((q) => ({ ...q, sectorName })),
                          });
                          for (const s of sockets) {
                            if (s.readyState === 1) {
                              try {
                                s.send(sectorPayload);
                              } catch {
                                // ignore
                              }
                            }
                          }
                        }
                      }

                      // Отправляем сообщение о завершении квеста
                      if (reward) {
                        try {
                          const nickname = presenceEntry?.nickname ?? "Игрок";
                          // Получаем название сектора
                          const sector = services.sectorService.sectors.get(presenceEntry.sectorId || "");
                          const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : "секторе";
                          const chatEntry = {
                            id: `quest-${Date.now()}-${user.id}`,
                            userId: user.id,
                            nickname: "Система",
                            text: `${nickname} выполнил ежедневный квест в ${sectorName}! Награда: +${reward.exp} опыта, +${reward.tokens} токенов.`,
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
                }
              } else {
                // Квест истёк по времени или был удалён - отправляем обновление клиенту
                const sector = services.sectorService.sectors.get(presenceEntry.sectorId);
                const sectorName = sector ? services.sectorService.getSectorDisplayName(sector) : undefined;
                const allActiveQuests = await services.quest.getAllActiveQuests(user.id, presenceEntry.sectorId);
                const mobQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "mob_kills");
                const pvpQuestInfo = await services.quest.getQuestInfo(user.id, presenceEntry.sectorId, "pvp_kills");

                const sockets = services.presence.getSockets(user.id);
                if (sockets) {
                  // Отправляем активные квесты (если есть)
                  if (allActiveQuests.length > 0) {
                    for (const activeQuest of allActiveQuests) {
                      const questWithName = { ...activeQuest, sectorName };
                      const payload = JSON.stringify({
                        type: "quest_progress",
                        quest: questWithName,
                        sectorId: presenceEntry.sectorId,
                        sectorName: sectorName,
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
                  }

                  // Отправляем информацию о секторе
                  const payload = JSON.stringify({
                    type: "quest_progress",
                    quest: null,
                    sectorId: presenceEntry.sectorId,
                    sectorName: sectorName,
                    available: mobQuestInfo.available || pvpQuestInfo.available,
                    completedAt: mobQuestInfo.completedAt || pvpQuestInfo.completedAt,
                    timeUntilReset: mobQuestInfo.timeUntilReset || pvpQuestInfo.timeUntilReset,
                    questInfo: {
                      mob_kills: mobQuestInfo,
                      pvp_kills: pvpQuestInfo,
                    },
                    activeQuests: allActiveQuests.map((q) => ({ ...q, sectorName })),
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
              }
            } catch (err) {
              console.error("Failed to update quest progress:", err);
            }
          }
        }
        setTimeout(() => {
          services.sectorService.spawnEnemyPublic(sector);
          services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }, ENEMY_RESPAWN_MS);
      } else {
        services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
      }
    }
  }
}