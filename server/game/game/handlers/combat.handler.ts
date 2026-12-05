import type { ResolvedUser } from "../db.service";
import { CombatHandlerPorts } from "./types";
import { CombatPveHandler } from "./combat-pve.handler";
import { CombatPvpHandler } from "./combat-pvp.handler";

/**
 * Combat facade — delegates to PvE and PvP sub-handlers.
 * WS6B: mechanical split of handleEnemyHit / handlePlayerHit into
 * combat-pve.handler.ts and combat-pvp.handler.ts.
 */
export class CombatHandler {
  private readonly pveHandler: CombatPveHandler;
  private readonly pvpHandler: CombatPvpHandler;

  constructor(services: CombatHandlerPorts) {
    this.pveHandler = new CombatPveHandler(services);
    this.pvpHandler = new CombatPvpHandler(services);
  }

  async handleEnemyHit(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: CombatHandlerPorts
  ): Promise<void> {
    return this.pveHandler.handleEnemyHit(user, message, services);
  }

  async handlePlayerHit(
    user: ResolvedUser,
    message: Record<string, unknown>,
    services: CombatHandlerPorts
  ): Promise<void> {
    return this.pvpHandler.handlePlayerHit(user, message, services);
  }
}