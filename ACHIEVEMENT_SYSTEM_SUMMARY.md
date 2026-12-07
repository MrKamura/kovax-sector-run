# Achievement System Implementation Summary

## Files Created

### 1. `server/game/shared/achievement-defs.ts`
**Purpose**: Static definitions of all 30 achievements with helper functions.

**Exports**:
- `AchievementCategory` type: "pve" | "pvp" | "exploration" | "social" | "survival" | "special"
- `AchievementConditionType` type: 15 different condition types
- `AchievementDef` type: Full achievement definition structure
- `ACHIEVEMENT_DEFS`: Array of 30 achievement definitions (exact match to migration 028)
- `getAchievementByKey(key: string)`: Lookup helper
- `getAchievementsByCategory(category)`: Filter helper

**Achievement Breakdown**:
- PvE: 8 achievements (kill counts, streaks, quests)
- PvP: 6 achievements (kill counts, revenge, streaks)
- Exploration: 5 achievements (sectors visited, grades)
- Social: 4 achievements (chat messages, tournament)
- Survival: 5 achievements (survival time, levels)
- Special: 3 achievements (scrap, tokens)

### 2. `server/game/game/achievement.service.ts`
**Purpose**: Core achievement service for tracking progress and unlocking.

**Exports**:
- `UserAchievement` type: Runtime achievement state with progress
- `AchievementService` class

**Methods**:
- `getAchievementsWithProgress(userId)`: Get all achievements with current progress (0..1)
- `checkAndUnlock(userId)`: Check and unlock achievements, award tokens
- `claimReward(userId, achievementKey)`: Claim reward for unlocked achievement
- `getStatValue(userId, conditionType)` (private): Map condition types to SQL queries

**Stat Mapping**:
- `mob_kills_total` → `player_tournament_stats.monster_kills_total`
- `pvp_kills_total` → `player_tournament_stats.pvp_kills_total`
- `monster_streak_best` → `player_tournament_stats.monster_streak_best`
- `pvp_streak_best` → `player_tournament_stats.pvp_streak_best`
- `revenge_kills_total` → `player_tournament_stats.revenge_kills_week` (proxy)
- `quests_completed_total` → COUNT from `user_quest_completions`
- `sectors_visited` → Returns 1 (needs tracking table)
- `chat_messages_sent` → COUNT from `chat_messages`
- `max_level_reached` → `players.level`
- `scrap_collected_total` → `players.resources->>'scrap'` (proxy)
- `tokens_earned_total` → `players.resources->>'tokens'` (proxy)
- `sector_grade_reached` → Parse from `players.sectorId` (e.g., "L1-03" → 3)
- `tournament_top10` → Check `tournament_winners` table
- `survival_time_no_damage` → Returns 0 (runtime-only)
- `damage_dealt_total` → Returns 0 (not tracked)

**Database Tables Used**:
- `achievements` (catalog)
- `user_achievements` (unlock tracking)
- `player_tournament_stats` (kill/streak stats)
- `user_quest_completions` (quest history)
- `chat_messages` (message count)
- `players` (level, resources, sectorId)
- `tournament_winners` (top 3 checks)

### 3. `server/game/game/login-streak.service.ts`
**Purpose**: Daily login streak tracking with rewards and freeze mechanic.

**Exports**:
- `LoginStreakInfo` type: Current streak state
- `LoginReward` type: Reward for a specific day
- `LoginStreakService` class

**Constants**:
- `MOSCOW_OFFSET_MS`: 3 hours (MSK timezone)
- `LOGIN_REWARDS`: 7-day cycle (50-200 tokens, 0-20 scrap, chest on day 7)

**Methods**:
- `getMoscowDate()` (private): Get YYYY-MM-DD in Moscow time
- `getMoscowYesterday()` (private): Get yesterday's date
- `isConsecutive(lastDate)` (private): Check if login was yesterday
- `getStreakInfo(userId)`: Get current streak state
- `processLogin(userId)`: Process login, update streak, award reward
- `freezeStreak(userId)`: Use 100 tokens to freeze streak
- `getRewardForDay(day)` (private): Get reward for day 1-7 (cycles)

**Reward Cycle**:
- Day 1: 50 tokens
- Day 2: 75 tokens
- Day 3: 100 tokens, 10 scrap
- Day 4: 125 tokens
- Day 5: 150 tokens, 20 scrap
- Day 6: 175 tokens
- Day 7: 200 tokens, chest

**Database Tables Used**:
- `user_login_streaks` (streak tracking)
- `players` (resources for rewards)

### 4. `server/game/game/offline-progress.service.ts`
**Purpose**: Calculate and award offline progress when player returns.

**Exports**:
- `OfflineProgress` type: Progress calculation result
- `OfflineProgressService` class

**Constants**:
- `MAX_OFFLINE_HOURS`: 12 hours cap
- `SCRAP_PER_HOUR_PER_LEVEL`: 5 scrap/hour/level
- `TOKENS_PER_HOUR_PER_LEVEL`: 2 tokens/hour/level

**Methods**:
- `calculateAndAward(userId)`: Calculate and award offline progress
- `calculatePreview(userId)`: Preview without awarding (for UI)

**Features**:
- Caps offline time at 12 hours
- Scales rewards by player level
- Marks as "stale" if gap > 1 minute
- Russian messages for normal and stale states

**Messages**:
- Normal: "Пока тебя не было ({hours} ч.), киперы собрали {scrap} скрапа и {tokens} токенов"
- Stale: "⚠ Нет соединения с сервером. Прогресс на момент последнего подключения: {hours} ч. → {scrap} скрапа, {tokens} токенов"

**Database Tables Used**:
- `players` (level, resources, lastOfflineProgressAt)

## Integration Notes

### Container Registration
Add to `server/container.ts`:

```typescript
import { AchievementService } from "./game/game/achievement.service";
import { LoginStreakService } from "./game/game/login-streak.service";
import { OfflineProgressService } from "./game/game/offline-progress.service";

export interface GameServices {
  // ... existing services
  achievements: AchievementService;
  loginStreak: LoginStreakService;
  offlineProgress: OfflineProgressService;
}

export function createGameServices(port = Number(process.env.PORT || 3000)): GameServices {
  const db = new DbService();
  // ... existing services
  
  const achievements = new AchievementService(db);
  const loginStreak = new LoginStreakService(db);
  const offlineProgress = new OfflineProgressService(db);
  
  return {
    db,
    // ... existing services
    achievements,
    loginStreak,
    offlineProgress,
  };
}
```

### Database Migrations Required
1. **Migration 028** (already exists): Creates `achievements` and `user_achievements` tables
2. **New migration needed**: Creates `user_login_streaks` table
3. **New migration needed**: Adds `lastOfflineProgressAt` column to `players` table

### Usage Examples

#### Check and Unlock Achievements
```typescript
const newlyUnlocked = await services.achievements.checkAndUnlock(userId);
if (newlyUnlocked.length > 0) {
  // Notify client of unlocked achievements
  broadcast.toUser(userId, "achievements:unlocked", { achievements: newlyUnlocked });
}
```

#### Get Achievement Progress
```typescript
const progress = await services.achievements.getAchievementsWithProgress(userId);
// Send to client for UI display
```

#### Process Daily Login
```typescript
const { reward, streak } = await services.loginStreak.processLogin(userId);
if (reward) {
  broadcast.toUser(userId, "login:reward", { reward, streak });
}
```

#### Award Offline Progress
```typescript
const progress = await services.offlineProgress.calculateAndAward(userId);
if (progress) {
  broadcast.toUser(userId, "offline:progress", progress);
}
```

## Design Decisions

1. **No DI Framework**: Follows existing pattern of plain TypeScript classes
2. **Snake_case for migrations**: Matches existing database schema
3. **Moscow Time**: All date calculations use MSK timezone (UTC+3)
4. **Proxy Stats**: Some stats use proxies (e.g., `revenge_kills_week` for total) until proper columns are added
5. **Reward Cycling**: Login rewards cycle every 7 days
6. **Stale Detection**: Offline progress marks as stale if gap > 1 minute (indicates connection issues)
7. **Level Scaling**: Offline progress scales by player level to reward progression

## Future Enhancements

1. Add proper `revenge_kills_total` column to `player_tournament_stats`
2. Create `sector_visits` tracking table for accurate `sectors_visited` stat
3. Add `damage_dealt_total` tracking
4. Implement runtime `survival_time_no_damage` tracking in world tick
5. Add cosmetic unlock logic (currently just returns cosmetic key)
6. Add title unlock logic (currently just returns title key)
7. Create REST endpoints for achievement/streak/offline APIs
8. Add WebSocket handlers for real-time updates