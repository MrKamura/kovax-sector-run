import type { GameSocket } from "../types";
import type { ResolvedUser } from "../db.service";
import { WorldInteractHandlerPorts } from "./types";
import { randBetween } from "../utils";
import { PICKUP_RESPAWN_MS } from "../../config/constants";

/**
 * World interaction handlers for pickups and asteroids
 */
export class WorldInteractHandler {
  private readonly services: WorldInteractHandlerPorts;

  constructor(services: WorldInteractHandlerPorts) {
    this.services = services;
  }

  /**
   * Handle pickup collection
   */
  async handlePickupCollect(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: WorldInteractHandlerPorts
  ): Promise<void> {
    const pickupId = Number(message.pickupId);
    const entry = services.presence.getEntry(user.id);
    const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
    if (!sector) return;
    const pickup = sector.world.pickups.get(pickupId);
    if (pickup) {
      sector.world.pickups.delete(pickupId);
      if (pickup.resource === "tokens" && (pickup.amount == null || pickup.amount > 0)) {
        const addTokens = Math.max(1, Number(pickup.amount) || 1);
        try {
          const player = await services.db.getPlayerByUserId(user.id);
          if (player) {
            const resources = player.resources || { scrap: 0, tokens: 0 };
            const nextResources = {
              scrap: Number(resources.scrap ?? 0) || 0,
              tokens: (Number(resources.tokens ?? 0) || 0) + addTokens,
            };
            await services.db.updatePlayer(user.id, { resources: nextResources });
            services.broadcast.sendPlayerUpdate(user.id, { resources: nextResources }, services.presence);
          }
        } catch (err) {
          console.error("Failed to grant token pickup:", err);
        }
      } else if (pickup.resource !== "tokens") {
        setTimeout(() => {
          services.sectorService.spawnPickupPublic(
            sector,
            pickup.resource,
            randBetween(100, sector.config.width - 100),
            randBetween(100, sector.config.height - 100)
          );
          services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
        }, PICKUP_RESPAWN_MS);
      }
      services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
    }
  }

  /**
   * Handle asteroid destruction
   */
  async handleAsteroidDestroy(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: WorldInteractHandlerPorts
  ): Promise<void> {
    const asteroidId = Number(message.asteroidId);
    const entry = services.presence.getEntry(user.id);
    const sector = entry ? services.sectorService.sectors.get(entry.sectorId) : null;
    if (sector && sector.world.asteroids.delete(asteroidId)) {
      services.broadcast.broadcastWorld(sector.id, services.sectorService, services.presence);
    }
  }
}
