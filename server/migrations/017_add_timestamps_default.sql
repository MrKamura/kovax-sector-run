-- Update existing daily_quests timestamps to have DEFAULT NOW()
ALTER TABLE daily_quests 
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN updated_at SET DEFAULT NOW();
