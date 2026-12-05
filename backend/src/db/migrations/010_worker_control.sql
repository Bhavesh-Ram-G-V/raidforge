-- 010_worker_control.sql
-- Tracks desired worker state so Kill Worker keeps the worker stopped until explicitly restarted.

CREATE TABLE IF NOT EXISTS worker_control (
  id TEXT PRIMARY KEY DEFAULT 'default',
  desired_state TEXT NOT NULL DEFAULT 'running' CHECK (desired_state IN ('running', 'killed')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO worker_control (id, desired_state)
VALUES ('default', 'running')
ON CONFLICT (id) DO NOTHING;
