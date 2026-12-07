-- 028_add_achievements.sql
-- Achievement catalog and per-user unlock tracking.

-- Catalog of all achievements (static, seeded below).
CREATE TABLE IF NOT EXISTS achievements (
  id SERIAL PRIMARY KEY,
  key VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL,
  category VARCHAR(40) NOT NULL CHECK (category IN ('pve', 'pvp', 'exploration', 'social', 'survival', 'special')),
  icon VARCHAR(80),
  condition_type VARCHAR(40) NOT NULL,
  condition_target INTEGER NOT NULL,
  reward_tokens INTEGER NOT NULL DEFAULT 0,
  reward_cosmetic VARCHAR(80),
  reward_title VARCHAR(120),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Which achievements a player has unlocked.
CREATE TABLE IF NOT EXISTS user_achievements (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  reward_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE(user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id ON user_achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_achievement_id ON user_achievements(achievement_id);

COMMENT ON TABLE achievements IS 'Static catalog of all achievements (seeded, idempotent).';
COMMENT ON TABLE user_achievements IS 'Per-user achievement unlock record with reward claim state.';

-- ── Seed achievements ──────────────────────────────────────────────
-- PvE (8)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('kill_100_mobs',  'Первая кровь',    'Убить 100 мобов',        'pve', '⚔️',  'mob_kills_total',        100,   50, NULL, NULL, 1),
  ('kill_500_mobs',  'Охотник',         'Убить 500 мобов',        'pve', '🏹',  'mob_kills_total',        500,  200, NULL, NULL, 2),
  ('kill_1000_mobs', 'Истребитель',     'Убить 1000 мобов',       'pve', '💀',  'mob_kills_total',       1000,  500, 'beam',   NULL, 3),
  ('kill_5000_mobs', 'Уничтожитель',    'Убить 5000 мобов',       'pve', '☠️',  'mob_kills_total',       5000, 2000, 'shield', NULL, 4),
  ('streak_10',      'Серия',           '10 убийств подряд',      'pve', '🔥',  'monster_streak_best',     10,  100, NULL, NULL, 5),
  ('streak_25',      'Неудержимый',     '25 убийств подряд',      'pve', '💥',  'monster_streak_best',     25,  300, 'fury',  NULL, 6),
  ('streak_50',      'Легенда арены',   '50 убийств подряд',      'pve', '👑',  'monster_streak_best',     50, 1000, 'fury',  NULL, 7),
  ('quests_50',      'Квестолог',       'Выполнить 50 квестов',   'pve', '📋',  'quests_completed_total',  50,  250, NULL, NULL, 8)
ON CONFLICT (key) DO NOTHING;

-- PvP (6)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('pvp_10',         'Первая кровь',    'Убить 10 игроков',       'pvp', '🩸',  'pvp_kills_total',         10,  100, NULL, NULL, 10),
  ('pvp_50',         'Ветеран',         'Убить 50 игроков',       'pvp', '🎖️',  'pvp_kills_total',         50,  500, NULL, NULL, 11),
  ('pvp_200',        'Палач',           'Убить 200 игроков',      'pvp', '⚡',  'pvp_kills_total',        200, 2000, 'warp',  NULL, 12),
  ('revenge_10',     'Мститель',        '10 убийств из мести',    'pvp', '😤',  'revenge_kills_total',     10,  200, NULL, NULL, 13),
  ('revenge_50',     'Каратель',        '50 убийств из мести',    'pvp', '🔱',  'revenge_kills_total',     50, 1000, 'gravity', NULL, 14),
  ('pvp_streak_5',   'Ярость битвы',    '5 PvP убийств подряд',   'pvp', '🗡️',  'pvp_kills_total',          5,  300, NULL, NULL, 15)
ON CONFLICT (key) DO NOTHING;

-- Exploration (5)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('sectors_5',      'Исследователь',   'Побывать в 5 секторах',     'exploration', '🧭', 'sectors_visited',   5,  100, NULL, NULL, 20),
  ('sectors_15',     'Странник',        'Побывать в 15 секторах',    'exploration', '🌍', 'sectors_visited',  15,  300, NULL, NULL, 21),
  ('sectors_25',     'Картограф',       'Побывать во всех 25 секторах', 'exploration', '🗺️', 'sectors_visited', 25, 1000, 'haste', NULL, 22),
  ('grade_3',        'Смелый',          'Достичь сектора grade 3',   'exploration', '🏔️', 'max_level_reached',  3,  200, NULL, NULL, 23),
  ('grade_5',        'Легенда секторов','Достичь сектора grade 5',   'exploration', '⭐',  'max_level_reached',  5, 2000, 'heal',  NULL, 24)
ON CONFLICT (key) DO NOTHING;

-- Social (4)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('chat_50',          'Болтун',      'Отправить 50 сообщений',    'social', '💬', 'chat_messages_sent',  50,  100, NULL, NULL, 30),
  ('chat_200',         'Собеседник',  'Отправить 200 сообщений',   'social', '🗨️', 'chat_messages_sent', 200,  300, NULL, NULL, 31),
  ('chat_500',         'Радиоголос',  'Отправить 500 сообщений',   'social', '📡', 'chat_messages_sent', 500,  750, NULL, NULL, 32),
  ('tournament_top10', 'Чемпион',     'Войти в топ-10 турнира',    'social', '🏆', 'pvp_kills_total',      1,  500, NULL, 'tournament_champion', 33)
ON CONFLICT (key) DO NOTHING;

-- Survival (5)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('survive_5min',  'Выживший',    'Выжить 5 минут без урона',    'survival', '🛡️', 'survival_time_no_damage',  300,  100, NULL, NULL, 40),
  ('survive_15min', 'Неуязвимый',  'Выжить 15 минут без урона',   'survival', '💎', 'survival_time_no_damage',  900,  300, NULL, NULL, 41),
  ('survive_30min', 'Бессмертный', 'Выжить 30 минут без урона',   'survival', '✨', 'survival_time_no_damage', 1800,  750, 'shield', NULL, 42),
  ('level_50',      'Половина пути','Достичь 50 уровня',          'survival', '📈', 'max_level_reached',         50,  500, NULL, NULL, 43),
  ('level_100',     'Абсолют',     'Достичь 100 уровня',          'survival', '🌟', 'max_level_reached',        100, 5000, 'beam',  NULL, 44)
ON CONFLICT (key) DO NOTHING;

-- Special (3)
INSERT INTO achievements (key, name, description, category, icon, condition_type, condition_target, reward_tokens, reward_cosmetic, reward_title, sort_order) VALUES
  ('scrap_1000',   'Металлурт', 'Собрать 1000 скрапа',    'special', '⚙️', 'mob_kills_total',  1000,  150, NULL, NULL, 50),
  ('scrap_10000',  'Магнат',    'Собрать 10000 скрапа',   'special', '💰', 'mob_kills_total', 10000, 1000, NULL, NULL, 51),
  ('tokens_5000',  'Богач',     'Накопить 5000 токенов',  'special', '💎', 'pvp_kills_total',     1,  500, NULL, NULL, 52)
ON CONFLICT (key) DO NOTHING;