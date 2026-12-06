-- Add isAdmin flag to users table for developer mode access
-- Migration is idempotent (IF NOT EXISTS)

ALTER TABLE users
ADD COLUMN IF NOT EXISTS "isAdmin" BOOLEAN NOT NULL DEFAULT FALSE;

-- Create index for faster admin lookups (optional but good practice)
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON users("isAdmin") WHERE "isAdmin" = TRUE;

-- Example: make first user an admin (uncomment and adjust user ID/email as needed)
-- UPDATE users SET "isAdmin" = TRUE WHERE id = 1;
-- UPDATE users SET "isAdmin" = TRUE WHERE email = 'admin@example.com';