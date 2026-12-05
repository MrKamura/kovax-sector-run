import type { GameSocket } from "../types";
import type { PresenceEntry } from "../types";
import type { ResolvedUser } from "../db.service";
import { SkillsHandlerPorts } from "./types";
import {
  SPAWN_IMMUNITY_UNTIL_FIRST_ACTION,
  SPAWN_IMMUNITY_AFTER_ACTION_MS,
  FURY_DAMAGE_MULT,
  GRAVITY_PIT_RADIUS,
  GRAVITY_PIT_DURATION_MS,
} from "../../config/constants";
import { randBetween, randInt } from "../utils";
import { recordPlaystyleSkillUse } from "../appearance.util";
import { playstyleKeyForSkillMessage } from "../../shared/keeperAppearance";

/**
 * Skill-specific message handlers extracted from MessageHandlerService
 * Handles skill_immunity, skill_healing, skill_fury, skill_gravity_pit, skill_teleport
 */
export class SkillsHandler {
  private readonly services: SkillsHandlerPorts;

  constructor(services: SkillsHandlerPorts) {
    this.services = services;
  }

  private startSpawnImmunityIfNeeded(
    entry: PresenceEntry | undefined,
    userId: number
  ): void {
    if (!entry || entry.invulnerableUntil < SPAWN_IMMUNITY_UNTIL_FIRST_ACTION) return;
    const now = Date.now();
    entry.invulnerableUntil = now + SPAWN_IMMUNITY_AFTER_ACTION_MS;
    this.services.presence.setEntry(userId, entry);
    this.services.broadcast.sendSelfUpdate(
      userId,
      { serverTime: now, invulnerableUntil: entry.invulnerableUntil },
      this.services.presence
    );
  }

  private noteSkillPlaystyle(user: ResolvedUser, messageType: string): void {
    const key = playstyleKeyForSkillMessage(messageType);
    if (!key) return;
    void recordPlaystyleSkillUse(this.services, user.id, key, true);
  }

  /** Skills may fire when there is no active zone, or the player is outside it. */
  private canActivateSkill(entry: PresenceEntry | undefined): entry is PresenceEntry {
    if (!entry) return false;
    const sector = this.services.sectorService.sectors.get(entry.sectorId);
    const zone = sector?.world?.safeZone;
    return (
      !zone ||
      zone.expiresAt <= Date.now() ||
      !this.services.sectorService.isInsideSafeZone(zone, entry.x, entry.y)
    );
  }

  private handleImmunitySkill(
    user: ResolvedUser,
    entry: PresenceEntry,
    message: Record<string, unknown>
  ): void {
    const durationMs = Math.min(
      10000,
      Math.max(1000, Number(message.durationMs) || 5000)
    );
    entry.invulnerableUntil = Date.now() + durationMs;
    this.services.broadcast.broadcastPresence(entry.sectorId, this.services.presence);
    this.services.broadcast.sendSelfUpdate(
      user.id,
      { serverTime: Date.now(), invulnerableUntil: entry.invulnerableUntil },
      this.services.presence
    );
    this.noteSkillPlaystyle(user, "skill_immunity");
  }

  private handleFurySkill(
    user: ResolvedUser,
    entry: PresenceEntry,
    message: Record<string, unknown>
  ): void {
    const durationMs = Math.min(
      15000,
      Math.max(1000, Number(message.durationMs) || 7000)
    );
    const furyDamageMult = Number(message.furyDamageMult);
    entry.furyExpiresAt = Date.now() + durationMs;
    entry.furyDamageMult =
      Number.isFinite(furyDamageMult) && furyDamageMult >= 1 && furyDamageMult <= 2
        ? furyDamageMult
        : FURY_DAMAGE_MULT;
    this.services.broadcast.broadcastPresence(entry.sectorId, this.services.presence);
    this.noteSkillPlaystyle(user, "skill_fury");
  }

  private handleGravityPitSkill(
    user: ResolvedUser,
    entry: PresenceEntry,
    message: Record<string, unknown>
  ): void {
    const sector = this.services.sectorService.sectors.get(entry.sectorId);
    if (!sector) return;
    const margin = 100;
    const x = Math.min(sector.config.width - margin, Math.max(margin, entry.x));
    const y = Math.min(sector.config.height - margin, Math.max(margin, entry.y));
    const durationMs = Math.min(
      15000,
      Math.max(2000, Number(message.durationMs) || GRAVITY_PIT_DURATION_MS)
    );
    const radius = Math.min(
      300,
      Math.max(80, Number(message.radius) || GRAVITY_PIT_RADIUS)
    );
    if (!Array.isArray(sector.world.gravityPits)) sector.world.gravityPits = [];
    sector.world.gravityPits.push({
      id: `gp-${Date.now()}-${randInt(100, 999)}`,
      x,
      y,
      radius,
      expiresAt: Date.now() + durationMs,
      ownerUserId: entry.userId,
    });
    this.services.broadcast.broadcastWorld(
      entry.sectorId,
      this.services.sectorService,
      this.services.presence
    );
    this.noteSkillPlaystyle(user, "skill_gravity_pit");
  }

  private handleTeleportSkill(
    user: ResolvedUser,
    entry: PresenceEntry,
    message: Record<string, unknown>,
    socket: GameSocket
  ): void {
    const sector = this.services.sectorService.sectors.get(entry.sectorId);
    if (!sector) return;
    const width = sector.config.width;
    const height = sector.config.height;
    const margin = 120;
    const castTimeMs = Math.min(
      5000,
      Math.max(500, Number(message.durationMs) || 3000)
    );
    this.noteSkillPlaystyle(user, "skill_teleport");
    setTimeout(() => {
      const current = this.services.presence.getEntry(entry.userId);
      const currentSector = current
        ? this.services.sectorService.sectors.get(current.sectorId)
        : null;
      if (!current || !currentSector || currentSector.id !== sector.id) return;
      const x = randBetween(margin, width - margin);
      const y = randBetween(margin, height - margin);
      current.x = x;
      current.y = y;
      current.updatedAt = Date.now();
      this.services.presence.setEntry(entry.userId, current);
      this.services.broadcast.broadcastPresence(
        current.sectorId,
        this.services.presence
      );
      try {
        socket.send(JSON.stringify({ type: "teleport_complete", x, y }));
      } catch {
        // client may have disconnected
      }
    }, castTimeMs);
  }

  private readonly skillHandlers: Record<
    string,
    (
      user: ResolvedUser,
      message: Record<string, unknown>,
      services: SkillsHandlerPorts,
      socket: GameSocket
    ) => void
  > = {
    skill_immunity: (user, message, services, _socket) => {
      const entry = services.presence.getEntry(user.id);
      if (entry) this.startSpawnImmunityIfNeeded(entry, user.id);
      if (this.canActivateSkill(entry)) {
        this.handleImmunitySkill(user, entry, message);
      }
    },
    skill_healing: (user, message, services, _socket) => {
      const entry = services.presence.getEntry(user.id);
      if (entry) this.startSpawnImmunityIfNeeded(entry, user.id);
      if (this.canActivateSkill(entry)) {
        const durationMs = Math.min(
          10000,
          Math.max(1000, Number(message.durationMs) || 5000)
        );
        entry.healingExpiresAt = Date.now() + durationMs;
        entry.lastHealingRegenAt = 0;
        services.broadcast.broadcastPresence(entry.sectorId, services.presence);
        this.noteSkillPlaystyle(user, "skill_healing");
      }
    },
    skill_fury: (user, message, services, _socket) => {
      const entry = services.presence.getEntry(user.id);
      if (entry) this.startSpawnImmunityIfNeeded(entry, user.id);
      if (this.canActivateSkill(entry)) {
        this.handleFurySkill(user, entry, message);
      }
    },
    skill_gravity_pit: (user, message, services, _socket) => {
      const entry = services.presence.getEntry(user.id);
      if (entry) this.startSpawnImmunityIfNeeded(entry, user.id);
      if (this.canActivateSkill(entry)) {
        this.handleGravityPitSkill(user, entry, message);
      }
    },
    skill_teleport: (user, message, services, socket) => {
      const entry = services.presence.getEntry(user.id);
      if (entry) this.startSpawnImmunityIfNeeded(entry, user.id);
      if (this.canActivateSkill(entry)) {
        this.handleTeleportSkill(user, entry, message, socket);
      }
    },
  };

  handle(
    user: ResolvedUser,
    message: Record<string, unknown>,
    socket: GameSocket,
    services: SkillsHandlerPorts
  ): void {
    const handler = this.skillHandlers[message.type as string];
    if (handler) {
      handler(user, message, services, socket);
    }
  }
}
