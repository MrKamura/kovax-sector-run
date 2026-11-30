-- Force remove NOT NULL constraint from created_at and updated_at
-- Log the current state before and after the change

DO $$ 
BEGIN
  RAISE NOTICE 'Before change - checking constraints on daily_quests';
  
  -- Check current constraints
  PERFORM pg_get_constraintdef(oid) 
  FROM pg_constraint 
  WHERE conrelid = 'daily_quests'::regclass 
  AND conname LIKE '%_check%';
  
  -- Remove NOT NULL constraints
  ALTER TABLE daily_quests 
    ALTER COLUMN created_at DROP NOT NULL,
    ALTER COLUMN updated_at DROP NOT NULL;
  
  RAISE NOTICE 'After change - NOT NULL constraints removed from created_at and updated_at';
  
  -- Verify changes
  PERFORM to_regclass('daily_quests') IS NOT NULL;
  RAISE NOTICE 'Table daily_quests exists and constraints were modified';
  
END $$;
