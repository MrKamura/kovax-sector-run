-- 030_add_offline_progress.sql
-- Track when offline progress was last calculated/claimed for each player.

ALTER TABLE players
ADD COLUMN IF NOT EXISTS last_offline_progress_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_players_last_offline_progress_at ON players(last_offline_progress_at);