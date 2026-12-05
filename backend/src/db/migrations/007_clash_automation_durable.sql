-- 007_clash_automation_durable.sql
-- Durable execution, player village state, action intents, and event stream for Clash Automation Studio.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Ensure workflows has active_version_id and is_default flag
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS active_version_id UUID;
ALTER TABLE workflows ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false;

-- 1. Single local player state & game village synchronization
CREATE TABLE IF NOT EXISTS player_state (
  id TEXT PRIMARY KEY DEFAULT 'default_player',
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro')),
  subscription_active BOOLEAN NOT NULL DEFAULT false,
  is_offline BOOLEAN NOT NULL DEFAULT false,
  wifi_disconnected BOOLEAN NOT NULL DEFAULT false,
  gold INTEGER NOT NULL DEFAULT 1800,
  elixir INTEGER NOT NULL DEFAULT 1200,
  elixir_storage_cap INTEGER NOT NULL DEFAULT 7000,
  gems INTEGER NOT NULL DEFAULT 250,
  town_hall_level INTEGER NOT NULL DEFAULT 2,
  collectors JSONB NOT NULL DEFAULT '[
    {"id":"collector_1","buildingId":10,"name":"Elixir Collector Lv.2","x":17,"y":4,"level":2,"current_elixir":1850,"max_capacity":2000,"is_full":true,"production_per_sec":25},
    {"id":"collector_2","buildingId":11,"name":"Elixir Collector Lv.1","x":21,"y":7,"level":1,"current_elixir":1420,"max_capacity":1500,"is_full":true,"production_per_sec":20}
  ]'::jsonb,
  village_layout JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO player_state (id)
VALUES ('default_player')
ON CONFLICT (id) DO NOTHING;

-- 2. Immutable workflow graph snapshots per version
CREATE TABLE IF NOT EXISTS workflow_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  graph_json JSONB NOT NULL,
  graph_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (workflow_id, version)
);

-- 3. Durable workflow runs with leasing, fencing, timers, and context checkpoints
CREATE TABLE IF NOT EXISTS workflow_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_id UUID REFERENCES workflows(id) ON DELETE CASCADE,
  workflow_version_id UUID NOT NULL REFERENCES workflow_versions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (
    status IN (
      'CREATED',
      'QUEUED',
      'RUNNING',
      'WAITING_TIMER',
      'WAITING_AGENT',
      'RECOVERY_REQUIRED',
      'RECONCILING',
      'PAUSED',
      'SUCCEEDED',
      'FAILED',
      'STOPPED'
    )
  ),
  current_node_id TEXT,
  iteration_index INTEGER NOT NULL DEFAULT 0,
  max_iterations INTEGER NOT NULL DEFAULT 10,
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  lease_version BIGINT NOT NULL DEFAULT 0,
  resume_at TIMESTAMPTZ,
  context_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workflow_runs_claim
  ON workflow_runs (status, resume_at, created_at);
CREATE INDEX IF NOT EXISTS idx_workflow_runs_lease
  ON workflow_runs (lease_expires_at)
  WHERE status IN ('RUNNING', 'RECONCILING');

-- 4. Per-node persisted execution records
CREATE TABLE IF NOT EXISTS node_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL,
  node_type TEXT NOT NULL DEFAULT '',
  iteration_index INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN (
      'PENDING',
      'RUNNING',
      'SUCCEEDED',
      'SKIPPED',
      'RETRY_WAIT',
      'RECONCILIATION_REQUIRED',
      'FAILED'
    )
  ),
  attempt INTEGER NOT NULL DEFAULT 1,
  input_json JSONB DEFAULT '{}'::jsonb,
  output_json JSONB DEFAULT '{}'::jsonb,
  error_json JSONB,
  started_at TIMESTAMPTZ DEFAULT now(),
  finished_at TIMESTAMPTZ,
  UNIQUE (run_id, node_id, iteration_index, attempt)
);

CREATE INDEX IF NOT EXISTS idx_node_executions_run
  ON node_executions (run_id, iteration_index, started_at);

-- 5. Idempotent side-effect action intents & reconciliation ledger
CREATE TABLE IF NOT EXISTS action_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES node_executions(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  action_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'INTENT_CREATED' CHECK (
    status IN ('INTENT_CREATED', 'EXECUTED', 'RECONCILED')
  ),
  request_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_action_intents_status
  ON action_intents (status, created_at);

-- 6. Append-only run event timeline for SSE & crash replay
CREATE TABLE IF NOT EXISTS run_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (run_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_run_events_seq
  ON run_events (run_id, sequence ASC);

-- 7. Worker heartbeat / status table for chaos demo visibility
CREATE TABLE IF NOT EXISTS worker_status (
  worker_id TEXT PRIMARY KEY,
  pid INTEGER,
  status TEXT NOT NULL DEFAULT 'alive',
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
