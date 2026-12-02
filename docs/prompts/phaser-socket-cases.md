# Phaser Arena Socket Message Types

This document lists all socket message types handled by `PhaserArena.tsx`.

## Socket Message Types - ALL MOVED TO socketDispatch

All socket message handling has been moved from `handleSocketMessage` in `PhaserArena.tsx` 
to dedicated handlers in `src/components/PhaserArena/socketDispatch.ts`.

### Core Game Messages
- ✅ `presence` - Player presence updates and server time synchronization
- ✅ `world` - World state updates (asteroids, black holes, gravity pits, etc.)
- ✅ `self` - Self player state updates (position, invulnerability, vengeance/hunted status)
- ✅ `player_update` - Player state updates (health, position, level, etc.)
- ✅ `death` - Player death information

### Gameplay Messages
- ✅ `teleport_complete` - Teleportation completion with new coordinates
- ✅ `exit_ready` - Notification that exit is ready
- ✅ `sector_kill_flash` - Sector kill announcement with killer and victim names
- ✅ `player_shot_result` - Result of a player shot (used for corrective laser logic)

### Quest Messages
- ✅ `quest_progress` - Quest progress updates, availability, completion, and active quests

## Status

✅ **COMPLETE** - All cases moved to socketDispatch per DS-2d requirements.
`handleSocketMessage` is now a one-liner delegate that routes to `socketDispatch`.

## Location

- Original: `src/components/PhaserArena.tsx` - `handleSocketMessage` (now delegate only)
- Handlers: `src/components/PhaserArena/socketDispatch.ts`
