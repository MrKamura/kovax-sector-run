-- 029_add_login_streaks.sql
-- Track daily login streaks per user (current, best, freeze tokens, lifetime days).

CREATE TABLE IF NOT EXISTS user_login_streaks (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  last_login_date DATE,
  freeze_count INTEGER NOT NULL DEFAULT 0,
  total_days INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_login_streaks_user_id ON user_login_streaks(user_id);

COMMENT ON TABLE user_login_streaks IS 'Per-user daily login streak tracking with freeze tokens and lifetime day count.';