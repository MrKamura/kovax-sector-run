-- Add appearance JSONB column to players table for storing keeper visual evolution
-- Migration is idempotent (IF NOT EXISTS)

ALTER TABLE players
ADD COLUMN IF NOT EXISTS appearance JSONB;

-- Create index for faster appearance lookups (optional)
CREATE INDEX IF NOT EXISTS idx_players_appearance ON players USING GIN (appearance);