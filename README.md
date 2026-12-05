# Clash Automation Studio

A local-first, crash-proof visual workflow automation studio integrated directly with the **Clash of Clans** web game (`game-testbed/`).

Built on an upgraded durable execution engine (React 18 + ReactFlow v11, Node.js 24/22 + Express 4, independent PostgreSQL-backed durable Worker, and Phaser 4 `crown-and-clan` game testbed).

---

## Architecture

- **Frontend (`frontend/`, port `3000`):**
  - **`/` (Primary Village View):** Full Clash of Clans game (`game-testbed`) synchronized live with PostgreSQL (`player_state`) via SSE. Includes **Go Offline / Go Online** simulation (locks manual taps while background automation keeps harvesting), **Pro Commander** subscription gate, and **Chaos Demo** controls (`Cut Wi-Fi`, `Kill Worker`).
  - **`/create-workflow` (Workflow Studio):** Game-themed ReactFlow canvas pre-loaded with the **Auto Elixir Collector Harvester** loop, live SSE node status highlighting, and a **Step & Recovery Timeline Drawer**.
- **API Process (`backend/src/index.js`, `npm run start:api`, port `3001`):** Serves game state APIs, workflow CRUD/versioning, subscription gating, chaos endpoints, SSE event streams (`/api/runs/:runId/events`, `/api/game/events`), and the built `game-testbed` at `/game/`.
- **Durable Worker Process (`backend/src/worker.js`, `npm run start:worker`):** Claims runs via `SELECT ... FOR UPDATE SKIP LOCKED` with lease + `lease_version` fencing, commits step checkpoints after every node, schedules non-blocking durable timers (`WAITING_TIMER`), reconciles unresolved `action_intents`, and resumes interrupted runs at `current_node_id` on restart without re-executing completed steps.
- **PostgreSQL 16 (`postgres`):** Authoritative durable state (`player_state`, `workflow_versions`, `workflow_runs`, `node_executions`, `action_intents`, `run_events`, `worker_status`).

---

## Quick Start (Docker Compose)

```bash
docker compose up --build
```

- **App / Village Home:** http://localhost:3000/
- **Workflow Studio:** http://localhost:3000/create-workflow
- **API Health:** http://localhost:3001/api/health

---

## Local Development (Without Docker for App Processes)

1. Start PostgreSQL (e.g. `docker compose up -d postgres`).
2. Build the Clash game testbed once:
   ```bash
   cd game-testbed
   npm install
   npm run build
   ```
3. Start the API and Worker in separate terminals:
   ```bash
   cd backend
   npm install
   npm run start:api
   ```
   ```bash
   cd backend
   npm run start:worker
   ```
4. Start the React frontend:
   ```bash
   cd frontend
   npm install
   npm start
   ```

---

## Proving Mid-Step Crash Recovery

1. Open `/` and click **Pro Commander** in the top navbar (or click **Run Workflow** to unlock via the paywall modal).
2. Navigate to `/create-workflow` (pre-loaded with **Auto Elixir Collector Harvester**).
3. Click **▶ Run Workflow** and toggle **🌙 Go Offline**.
4. Once **Step 1 (`coc_locate_collectors`)** completes and saves miner coordinates in PostgreSQL, click **💥 Kill Worker** (or **📡 Cut Wi-Fi**) right before/during **Step 2 (`coc_check_collector_full`)**.
5. Click **↻ Restart Worker** (or **📡 Restore Wi-Fi**).
6. Observe in the **Timeline & Recovery Drawer** that `run.recovery_started` increments `lease_version`, leaves Step 1 marked **Persisted in PostgreSQL (not re-executed)**, and resumes **directly at Step 2 (`coc_check_collector_full`)** to harvest Elixir into storage!
