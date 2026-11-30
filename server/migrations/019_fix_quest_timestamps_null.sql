-- Fix NULL constraint for created_at and updated_at in daily_quests
-- Allow NULL values temporarily to test if default values work

ALTER TABLE daily_quests 
  ALTER COLUMN created_at DROP NOT NULL,
  ALTER COLUMN updated_at DROP NOT NULL;
