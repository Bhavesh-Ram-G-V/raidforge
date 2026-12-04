CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS workflows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Untitled Workflow',
  graph JSONB NOT NULL DEFAULT '{"nodes":[],"edges":[]}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  encrypted_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(name, type)
);

CREATE TABLE IF NOT EXISTS executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued',
  trigger TEXT NOT NULL DEFAULT 'manual',
  results JSONB DEFAULT '[]',
  error TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_executions_workflow ON executions(workflow_id, created_at DESC);

CREATE TABLE IF NOT EXISTS templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  graph JSONB NOT NULL DEFAULT '{"nodes":[],"edges":[]}',
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_templates_public ON templates(is_public, created_at DESC);

-- Queue / concurrency / retry support
ALTER TABLE executions ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE executions ADD COLUMN IF NOT EXISTS max_retries INTEGER NOT NULL DEFAULT 3;
ALTER TABLE executions ADD COLUMN IF NOT EXISTS payload JSONB;

CREATE INDEX IF NOT EXISTS idx_executions_recovery ON executions(status) WHERE status IN ('queued', 'running');

-- Google OAuth tokens (per browser session)
CREATE TABLE IF NOT EXISTS google_tokens (
  session_id TEXT PRIMARY KEY,
  encrypted_tokens TEXT NOT NULL,
  google_email TEXT,
  google_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_google_tokens_email ON google_tokens(google_email);

-- Generic OAuth tokens for LinkedIn, Facebook, and future providers
CREATE TABLE IF NOT EXISTS oauth_tokens (
  session_id TEXT NOT NULL,
  provider   TEXT NOT NULL,   -- 'linkedin' | 'facebook'
  encrypted_tokens TEXT NOT NULL,
  user_email TEXT,
  user_name  TEXT,
  user_id    TEXT,            -- provider's own user/page ID
  extra_data TEXT,            -- JSON: page list, person URN, etc.
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_oauth_tokens_session ON oauth_tokens(session_id);

-- Per-session OAuth app credentials (BYOA: each user brings their own developer app)
-- Stores Client ID + Client Secret encrypted at rest, keyed by session + provider
CREATE TABLE IF NOT EXISTS user_oauth_apps (
  session_id TEXT NOT NULL,
  provider   TEXT NOT NULL,          -- 'google' | 'linkedin' | 'facebook'
  encrypted_app_creds TEXT NOT NULL, -- AES-256-GCM encrypted { clientId, clientSecret }
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_oauth_apps_session ON user_oauth_apps(session_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- MULTI-TENANT AUTH SYSTEM
-- ═══════════════════════════════════════════════════════════════════════════════

-- Tenants: each paying customer company is a tenant
CREATE TABLE IF NOT EXISTS tenants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  plan         TEXT NOT NULL DEFAULT 'standard',   -- 'standard' | 'pro' | 'enterprise'
  is_active    BOOLEAN NOT NULL DEFAULT false,      -- toggled on after payment confirmed
  created_by   UUID,                                -- platform_users.id of the super admin
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Special sentinel tenant for super admin's own workflows/templates
INSERT INTO tenants (id, company_name, plan, is_active)
VALUES ('00000000-0000-0000-0000-000000000001', 'Super Admin', 'enterprise', true)
ON CONFLICT DO NOTHING;

-- Platform users: super_admin / admin / user
CREATE TABLE IF NOT EXISTS platform_users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT,                              -- null for Google-only accounts
  google_id       TEXT,                              -- Google sub claim
  full_name       TEXT,
  avatar_url      TEXT,
  role            TEXT NOT NULL DEFAULT 'user',      -- 'super_admin' | 'admin' | 'user'
  tenant_id       UUID REFERENCES tenants(id),
  invited_by      UUID REFERENCES platform_users(id),
  is_active       BOOLEAN NOT NULL DEFAULT true,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_users_email     ON platform_users(email);
CREATE INDEX IF NOT EXISTS idx_platform_users_google_id ON platform_users(google_id);
CREATE INDEX IF NOT EXISTS idx_platform_users_tenant    ON platform_users(tenant_id);

-- Invite tokens: time-limited magic links for admin + user onboarding
CREATE TABLE IF NOT EXISTS invite_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token       TEXT NOT NULL UNIQUE,                  -- secure random hex
  email       TEXT NOT NULL,
  role        TEXT NOT NULL,                         -- 'admin' | 'user'
  tenant_id   UUID REFERENCES tenants(id),
  invited_by  UUID REFERENCES platform_users(id),
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invite_tokens_token   ON invite_tokens(token);
CREATE INDEX IF NOT EXISTS idx_invite_tokens_email   ON invite_tokens(email);

-- Audit logs: immutable record of auth + admin events
CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES platform_users(id) ON DELETE SET NULL,
  user_email  TEXT,                                  -- denormalized for readability
  action      TEXT NOT NULL,                         -- 'login' | 'logout' | 'invite_sent' | 'invite_redeemed' | 'tenant_activated' | 'tenant_deactivated'
  metadata    JSONB DEFAULT '{}',
  ip_address  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user      ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action    ON audit_logs(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created   ON audit_logs(created_at DESC);

-- ── Add tenant_id to existing tables (non-destructive) ───────────────────────

ALTER TABLE workflows  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);
ALTER TABLE credentials ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);
ALTER TABLE templates  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id);
ALTER TABLE templates  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES platform_users(id);

-- Attribute all existing (legacy) rows to the super admin sentinel tenant
UPDATE workflows  SET tenant_id = '00000000-0000-0000-0000-000000000001' WHERE tenant_id IS NULL;
UPDATE credentials SET tenant_id = '00000000-0000-0000-0000-000000000001' WHERE tenant_id IS NULL;
UPDATE templates  SET tenant_id = '00000000-0000-0000-0000-000000000001' WHERE tenant_id IS NULL;

-- Indexes for tenant-scoped queries
CREATE INDEX IF NOT EXISTS idx_workflows_tenant    ON workflows(tenant_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_credentials_tenant  ON credentials(tenant_id);
CREATE INDEX IF NOT EXISTS idx_templates_tenant    ON templates(tenant_id, created_at DESC);
