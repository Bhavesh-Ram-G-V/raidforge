-- Migration: 004_fix_auth_foreign_keys.sql
-- Drop legacy platform_users foreign key constraints that break with three user tables

ALTER TABLE password_reset_tokens DROP CONSTRAINT IF EXISTS password_reset_tokens_user_id_fkey;
ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;
ALTER TABLE invite_tokens DROP CONSTRAINT IF EXISTS invite_tokens_invited_by_fkey;
ALTER TABLE templates DROP CONSTRAINT IF EXISTS templates_created_by_fkey;
