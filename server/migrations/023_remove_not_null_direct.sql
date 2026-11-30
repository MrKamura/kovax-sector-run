-- Direct SQL to remove NOT NULL constraint using raw SQL
-- This bypasses any Sequential caching or other issues

-- Direct SQL to remove NOT NULL constraint using raw SQL
-- This bypasses any Sequelize caching or other issues

ALTER TABLE daily_quests ALTER COLUMN created_at DROP NOT NULL;
ALTER TABLE daily_quests ALTER COLUMN updated_at DROP NOT NULL;
