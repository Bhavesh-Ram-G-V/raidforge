-- Migration: 003_three_user_tables.sql
-- Create 3 separate tables for Super Admins, Admins, and Users

CREATE TABLE IF NOT EXISTS super_admins (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                  TEXT NOT NULL UNIQUE,
  password_hash          TEXT,
  google_id              TEXT,
  full_name              TEXT,
  avatar_url             TEXT,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  must_change_password   BOOLEAN NOT NULL DEFAULT false,
  failed_login_attempts  INT NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  last_login_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admins (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                  TEXT NOT NULL,
  password_hash          TEXT,
  google_id              TEXT,
  full_name              TEXT,
  avatar_url             TEXT,
  tenant_id              UUID REFERENCES tenants(id) ON DELETE CASCADE,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  must_change_password   BOOLEAN NOT NULL DEFAULT false,
  failed_login_attempts  INT NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  last_login_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT admins_email_tenant_unique UNIQUE(email, tenant_id)
);

CREATE TABLE IF NOT EXISTS users (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                  TEXT NOT NULL,
  password_hash          TEXT,
  google_id              TEXT,
  full_name              TEXT,
  avatar_url             TEXT,
  tenant_id              UUID REFERENCES tenants(id) ON DELETE CASCADE,
  invited_by             UUID,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  must_change_password   BOOLEAN NOT NULL DEFAULT false,
  failed_login_attempts  INT NOT NULL DEFAULT 0,
  locked_until           TIMESTAMPTZ,
  last_login_at          TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_tenant_unique UNIQUE(email, tenant_id)
);

-- Copy existing data from platform_users if platform_users table exists
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'platform_users') THEN
    -- Super admins
    INSERT INTO super_admins (id, email, password_hash, google_id, full_name, avatar_url, is_active, must_change_password, failed_login_attempts, locked_until, last_login_at, created_at, updated_at)
    SELECT id, LOWER(email), password_hash, google_id, full_name, avatar_url, is_active, COALESCE(must_change_password, false), COALESCE(failed_login_attempts, 0), locked_until, last_login_at, created_at, updated_at
    FROM platform_users WHERE role = 'super_admin'
    ON CONFLICT (email) DO NOTHING;

    -- Admins
    INSERT INTO admins (id, email, password_hash, google_id, full_name, avatar_url, tenant_id, is_active, must_change_password, failed_login_attempts, locked_until, last_login_at, created_at, updated_at)
    SELECT id, LOWER(email), password_hash, google_id, full_name, avatar_url, tenant_id, is_active, COALESCE(must_change_password, false), COALESCE(failed_login_attempts, 0), locked_until, last_login_at, created_at, updated_at
    FROM platform_users WHERE role = 'admin' AND tenant_id IS NOT NULL
    ON CONFLICT (email, tenant_id) DO NOTHING;

    -- Users
    INSERT INTO users (id, email, password_hash, google_id, full_name, avatar_url, tenant_id, invited_by, is_active, must_change_password, failed_login_attempts, locked_until, last_login_at, created_at, updated_at)
    SELECT id, LOWER(email), password_hash, google_id, full_name, avatar_url, tenant_id, invited_by, is_active, COALESCE(must_change_password, false), COALESCE(failed_login_attempts, 0), locked_until, last_login_at, created_at, updated_at
    FROM platform_users WHERE role = 'user' AND tenant_id IS NOT NULL
    ON CONFLICT (email, tenant_id) DO NOTHING;
  END IF;
END $$;
