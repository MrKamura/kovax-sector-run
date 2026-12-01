-- 025_add_player_playstyle.sql
-- Phase 3: skill-use counters for keeper visual archetype (cosmetics only).

ALTER TABLE players ADD COLUMN IF NOT EXISTS playstyle JSONB NOT NULL DEFAULT '{
  "healUses":0,"shieldUses":0,"furyUses":0,"warpUses":0,"gravityUses":0,"hasteUses":0
}'::jsonb;

COMMENT ON COLUMN players.playstyle IS 'Keeper evolution playstyle counters: healUses, shieldUses, furyUses, warpUses, gravityUses, hasteUses.';
