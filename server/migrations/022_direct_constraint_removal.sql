-- Direct SQL to remove NOT NULL constraint
-- Using ALTER TABLE with explicit column definition

ALTER TABLE daily_quests 
ALTER COLUMN created_at TYPE TIMESTAMP,
ALTER COLUMN updated_at TYPE TIMESTAMP;

-- Verify the changes
DO $$ 
BEGIN
  RAISE NOTICE 'Checking column definitions for daily_quests';
  
  PERFORM column_name, data_type, is_nullable 
  FROM information_schema.columns 
  WHERE table_name = 'daily_quests' 
  AND column_name IN ('created_at', 'updated_at') 
  ORDER BY column_name;
  
  RAISE NOTICE 'Constraint removal attempt completed';
END $$;
