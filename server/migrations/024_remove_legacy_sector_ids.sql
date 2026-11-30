-- 024_remove_legacy_sector_ids.sql
-- Legacy Sequelize/early seed used ids L1..L5; canonical format is L{level}-0{grade} (e.g. L1-01).
-- Remap references, then drop the bad sector rows.

-- Players
UPDATE players SET "sectorId" = 'L1-01' WHERE "sectorId" = 'L1';
UPDATE players SET "sectorId" = 'L2-01' WHERE "sectorId" = 'L2';
UPDATE players SET "sectorId" = 'L3-01' WHERE "sectorId" = 'L3';
UPDATE players SET "sectorId" = 'L4-01' WHERE "sectorId" = 'L4';
UPDATE players SET "sectorId" = 'L5-01' WHERE "sectorId" = 'L5';

-- Daily quests
UPDATE daily_quests SET sector_id = 'L1-01' WHERE sector_id = 'L1';
UPDATE daily_quests SET sector_id = 'L2-01' WHERE sector_id = 'L2';
UPDATE daily_quests SET sector_id = 'L3-01' WHERE sector_id = 'L3';
UPDATE daily_quests SET sector_id = 'L4-01' WHERE sector_id = 'L4';
UPDATE daily_quests SET sector_id = 'L5-01' WHERE sector_id = 'L5';

-- Quest completion history
UPDATE user_quest_completions SET sector_id = 'L1-01' WHERE sector_id = 'L1';
UPDATE user_quest_completions SET sector_id = 'L2-01' WHERE sector_id = 'L2';
UPDATE user_quest_completions SET sector_id = 'L3-01' WHERE sector_id = 'L3';
UPDATE user_quest_completions SET sector_id = 'L4-01' WHERE sector_id = 'L4';
UPDATE user_quest_completions SET sector_id = 'L5-01' WHERE sector_id = 'L5';

-- Chat messages (sector scope)
UPDATE chat_messages SET sector_id = 'L1-01' WHERE sector_id = 'L1';
UPDATE chat_messages SET sector_id = 'L2-01' WHERE sector_id = 'L2';
UPDATE chat_messages SET sector_id = 'L3-01' WHERE sector_id = 'L3';
UPDATE chat_messages SET sector_id = 'L4-01' WHERE sector_id = 'L4';
UPDATE chat_messages SET sector_id = 'L5-01' WHERE sector_id = 'L5';

-- Drop legacy sector rows (only exact L1..L5, not L1-01 etc.)
DELETE FROM sectors WHERE id IN ('L1', 'L2', 'L3', 'L4', 'L5');
