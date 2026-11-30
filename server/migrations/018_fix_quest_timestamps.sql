-- Fix timestamp types for daily_quests table
-- Change TIMESTAMPTZ to TIMESTAMP to match Sequelize expectations

ALTER TABLE daily_quests 
  ALTER COLUMN created_at TYPE TIMESTAMP USING created_at AT TIME ZONE 'UTC',
  ALTER COLUMN updated_at TYPE TIMESTAMP USING updated_at AT TIME ZONE 'UTC';
