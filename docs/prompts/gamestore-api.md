# GameStore Public API Documentation

This document lists the public fields and methods of the GameStore, grouped by functional area for easier navigation.

## Auth / Session Management

### Fields
- `user: UserState | null` - Currently authenticated user information
- `authLoading: boolean` - Whether an authentication operation is in progress
- `authError: string | null` - Authentication error message
- `sessionReady: boolean` - Whether the session has been initialized

### Methods
- `loadSession(): Promise<void>` - Load cached user session from localStorage
- `register(email: string, password: string): Promise<void>` - Register a new user
- `login(email: string, password: string): Promise<void>` - Log in an existing user
- `logout(): Promise<void>` - Log out the current user
- `setNickname(nickname: string): Promise<void>` - Update the user's nickname

## Player State

### Fields
- `player: PlayerState | null` - Current player state including level, stats, etc.
- `isLoading: boolean` - Whether player data is being loaded
- `error: string | null` - General error message
- `deathInfo: { lostTokens: number; lostExp: number; expPercent?: number; tokenPercent?: number; killedBy?: string; killedByUserId?: number } | null` - Death penalty information
- `levelUpCelebration: { level: number; previousLevel: number } | null` - Level up notification
- `pendingRespawn: boolean` - Whether a respawn is pending
- `vengeanceRespawnTargetUserId: number | null` - Target user ID for vengeance respawn
- `vengeance: { targetUserId: number; targetNickname: string; expiresAt: number; targetSectorId: string | null; targetSectorName: string | null } | null` - Cycle of Vengeance buff
- `hunted: { hunterUserId: number; hunterNickname: string; expiresAt: number } | null` - Hunted debuff
- `playerInSafeZone: boolean` - Whether the player is in a safe zone

### Methods
- `loadPlayer(): Promise<void>` - Load player data from the server
- `collectResource(resource: "scrap" | "tokens"): Promise<void>` - Collect resources
- `consumeEnergy(amount?: number): Promise<void>` - Consume energy
- `damagePlayer(amount: number): Promise<void>` - Apply damage to the player
- `craftRecipe(recipeId: string): Promise<void>` - Craft a recipe
- `upgradeShelter(): Promise<void>` - Upgrade the player's shelter
- `applyPlayerUpdate(patch: Partial<PlayerState> & { previousLevel?: number }): void` - Apply a partial update to player state
- `clearDeath(): void` - Clear death information
- `setDeathInfo(info: { lostTokens: number; lostExp: number; expPercent?: number; tokenPercent?: number; killedBy?: string; killedByUserId?: number } | null): void` - Set death information
- `clearLevelUpCelebration(): void` - Clear level up celebration
- `requestRespawn(): void` - Request a respawn
- `requestRespawnVengeance(killedByUserId: number): void` - Request a vengeance respawn
- `clearRespawnRequest(): void` - Clear respawn request

## Skills

### Fields
- `skillCooldowns: Record<string, number>` - Skill cooldown timestamps (skillId -> expiresAt in ms)
- `activeSkillEffect: { skillId: string; expiresAt: number } | null` - Currently active skill effect
- `pendingServerSkillEffect: { skillId: string; durationMs: number } | null` - Pending server skill effect to be sent

### Methods
- `loadMutation(): Promise<void>` - Load mutation data
- `purchaseMutationSkill(skillId: string): Promise<void>` - Purchase a mutation skill
- `startMutationUpgrade(skillId: string): Promise<void>` - Start a mutation upgrade
- `addSkill(skill: string): Promise<void>` - Add a skill to the player
- `setSkillSlots(slots: string[]): Promise<void>` - Set the player's skill slots
- `triggerSkillSlot(slotIndex: number): Promise<boolean>` - Trigger a skill slot
- `setActiveSkillEffect(effect: { skillId: string; expiresAt: number } | null): void` - Set active skill effect
- `setPendingServerSkillEffect(effect: { skillId: string; durationMs: number } | null): void` - Set pending server skill effect

## Quests

### Fields
- `dailyQuest: { id: number; sectorId: string; sectorName?: string; questType: "mob_kills" | "pvp_kills"; killsRequired: number; killsCompleted: number; timeLimitMinutes: number; startedAt: number; expiresAt: number; completedAt: number | null; failedAt: number | null; rewardExp: number; rewardTokens: number; timeRemaining: number } | null` - Current daily quest
- `activeQuests: Array<GameStore["dailyQuest"]>` - All active quests
- `questAvailable: boolean` - Whether a quest is available
- `currentSectorQuestInfo: { sectorId: string; sectorName: string; available: boolean; completedAt: number | null; timeUntilReset: number | null; questInfo?: { mob_kills?: { available: boolean; completedAt: number | null; timeUntilReset: number | null }; pvp_kills?: { available: boolean; completedAt: number | null; timeUntilReset: number | null } } } | null` - Current sector quest information
- `currentSectorId: string | null` - Current sector ID
- `currentSectorMeta: { id: string; level: number; grade: number; name: string; title?: string; color: string } | null` - Current sector metadata
- `currentSectorPvpAllowed: boolean` - Whether PvP is allowed in the current sector
- `questCompleteReward: { exp: number; tokens: number } | null` - Quest completion reward

### Methods
- `setDailyQuest(quest: GameStore["dailyQuest"]): void` - Set daily quest
- `setActiveQuests(quests: GameStore["activeQuests"]): void` - Set active quests
- `setQuestAvailable(available: boolean): void` - Set quest availability
- `setCurrentSectorQuestInfo(info: GameStore["currentSectorQuestInfo"]): void` - Set current sector quest information
- `setCurrentSectorId(id: string | null): void` - Set current sector ID
- `setCurrentSectorMeta(meta: GameStore["currentSectorMeta"]): void` - Set current sector metadata
- `setCurrentSectorPvpAllowed(value: boolean): void` - Set PvP allowed status
- `setQuestCompleteReward(reward: GameStore["questCompleteReward"]): void` - Set quest completion reward

## UI State

### Fields
- `exitRequested: boolean` - Whether game exit has been requested
- `exitCountdown: number | null` - Exit countdown in seconds
- `exitThenLogout: boolean` - Whether to logout after exit
- `lowHealthActive: boolean` - Whether low health warning is active
- `sectorKillFlash: { killerName: string; victimName: string } | null` - Sector kill flash message

### Methods
- `requestExitGame(): void` - Request to exit the game
- `setExitCountdown(seconds: number | null): void` - Set exit countdown
- `clearExitCountdown(): void` - Clear exit countdown
- `onExitRequestSent(): void` - Called when exit request is sent
- `setExitThenLogout(value: boolean): void` - Set exit then logout flag
- `setPlayerInSafeZone(value: boolean): void` - Set player in safe zone status
- `setLowHealthActive(value: boolean): void` - Set low health active status
- `setSectorKillFlash(v: { killerName: string; victimName: string } | null): void` - Set sector kill flash message

## Audio

### Fields
- `musicVolume: number` - Music volume (0..1)
- `sfxVolume: number` - Sound effects volume (0..1)

### Methods
- `setMusicVolume(value: number): void` - Set music volume
- `setSfxVolume(value: number): void` - Set sound effects volume

## Helper Types

### UserState
```typescript
{
  id: number;
  email: string;
  nickname: string;
  shipChoice: string;
}
```

### PlayerState (partial)
```typescript
{
  level: number;
  exp: number;
  expToNext: number;
  maxHealth: number;
  currentHealth: number;
  tokens: number;
  scrap: number;
  energy: number;
  maxEnergy: number;
  energyRegen: number;
  strength: number;
  agility: number;
  intelligence: number;
  defense: number;
  skillPoints: number;
  mutations: {
    purchasedSkills: Record<string, boolean>;
    skillLevels: Record<string, number>;
    upgradeInProgress: boolean;
  } | null;
  keeperAppearance: KeeperAppearance | null;
  sectorId: string | null;
  online: boolean;
}
```

## Usage

The GameStore is accessed via the `useGameStore()` hook in React components:

```typescript
import { useGameStore } from "@/store/gameStore";

function MyComponent() {
  const { player, user, loadPlayer } = useGameStore();
  
  React.useEffect(() => {
    loadPlayer();
  }, []);
  
  // ... use store values and methods
}
```
