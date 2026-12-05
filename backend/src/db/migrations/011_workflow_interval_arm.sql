-- 011_workflow_interval_arm.sql
-- Enables durable Automatic Interval re-triggering for armed workflows (e.g. every 5s).

ALTER TABLE workflows ADD COLUMN IF NOT EXISTS interval_armed BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS last_auto_run_at TIMESTAMPTZ;
