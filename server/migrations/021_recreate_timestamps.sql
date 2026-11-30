-- Recreate created_at and updated_at columns to allow NULL
-- This will drop the NOT NULL constraint permanently

BEGIN;

-- Drop the columns
ALTER TABLE daily_quests DROP COLUMN IF EXISTS created_at;
ALTER TABLE daily_quests DROP COLUMN IF EXISTS updated_at;

-- Recreate them with NULL allowed
ALTER TABLE daily_quests ADD COLUMN created_at TIMESTAMP DEFAULT NOW();
ALTER TABLE daily_quests ADD COLUMN updated_at TIMESTAMP DEFAULT NOW();

COMMIT;
