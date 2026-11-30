// TypeScript interfaces for database entities
// These replace the Sequelize model definitions

export interface GameSocket {
  id: number;
  userId: number;
  socket: any;
  x: number;
  y: number;
  rotation: number;
  sectorId: string | null;
  shipType: string;
  invulnerableUntil: number;
  lastPing: number;
  readyState?: number;
  close?: () => void;
  send?: (data: string) => void;
}

export interface PresenceEntry {
  id: number;
  userId: number;
  x: number;
  y: number;
  rotation: number;
  sectorId: string | null;
  shipType: string;
  invulnerableUntil: number;
  lastActionAt?: number;
  lastPing?: number;
  health?: number;
  maxHealth?: number;
  level?: number;
  isDead?: boolean;
  furyExpiresAt?: number;
  furyDamageMult?: number;
  vengeanceTargetUserId?: number;
  vengeanceExpiresAt?: number;
  huntedByUserId?: number;
  huntedExpiresAt?: number;
  hasPvpQuest?: boolean;
  nickname?: string;
  updatedAt?: number;
  wasInSafeZone?: boolean;
  firingAt?: number | null;
  lastSavedAt?: number;
  shipChoice?: string;
  // Additional properties from runtime
  shipName?: string;
  weapons?: any[];
  blueprints?: any[];
  cosmetics?: any[];
  shelterLevel?: number;
  mutations?: any;
  skills?: any[];
  resources?: any;
  monsterProgress?: any;
  damage?: number;
  exp?: number;
  expToNext?: number;
  posX?: number;
  posY?: number;
  rotation?: number;
  sectorId?: string | null;
  lastPositionAt?: Date | null;
}

export interface PlayerAttributes {
  id: number;
  userId: number;
  level: number;
  exp: number;
  posX: number | null;
  posY: number | null;
  rotation: number | null;
  sectorId: string | null;
  lastPositionAt: Date | null;
  // ... add other player attributes as needed
}

export type PlayerCreationAttributes = Omit<PlayerAttributes, "id">;

export interface PlayerResources {
  scrap: number;
  energy: number;
  tokens: number;
  weaponModule: number;
  engineModule: number;
  armorModule: number;
  hullModule: number;
  shieldModule: number;
  weaponLevel: number;
  engineLevel: number;
  armorLevel: number;
  hullLevel: number;
  shieldLevel: number;
  weaponExp: number;
  engineExp: number;
  armorExp: number;
  hullExp: number;
  shieldExp: number;
}

export interface MonsterProgressEntry {
  monsterId?: string;
  kills?: number;
  level?: number;
  exp?: number;
  expToNext?: number;
  health?: number;
  maxHealth?: number;
  damage?: number;
}

export interface PlayerMutationState {
  // ... define mutation state types
}

export interface UserAttributes {
  id: number;
  email: string;
  passwordHash: string;
  nickname: string | null;
  shipChoice: string | null;
  musicVolume: number;
  sfxVolume: number;
  chatPositionX: number | null;
  chatPositionY: number | null;
  chatWidth: number | null;
  chatHeight: number | null;
  chatOpacity: number | null;
}

export type UserCreationAttributes = Omit<UserAttributes, "id">;

export interface SessionAttributes {
  id: number;
  userId: number;
  token: string;
  expiresAt: Date | null;
}

export type SessionCreationAttributes = Omit<SessionAttributes, "id">;
