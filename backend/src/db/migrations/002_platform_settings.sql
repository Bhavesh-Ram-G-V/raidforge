-- Phase 2: Platform-wide settings table
CREATE TABLE IF NOT EXISTS platform_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

INSERT INTO platform_settings (key, value) VALUES
  ('password_policy',      '{"minLength":12,"requireUppercase":true,"requireNumber":true}'),
  ('session_timeout_hours','24'),
  ('product_name',         '"FlowForge"'),
  ('allow_google_login',   'true')
ON CONFLICT DO NOTHING;
