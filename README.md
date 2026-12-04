# RaidForge

An n8n-style visual workflow engine for crash-proof Clash of Clans raid automation, featuring step-level state persistence, deterministic idempotency keys, and automatic recovery after network drops or restarts.

Built for **Clash of Commits** (`PS-WEB-02`: *Unbreakable Clash of Clans Visual Raid Automation Engine*).

---

## Problem Statement

Farming resources, running back-to-back raids, retraining armies, and keeping builders busy while offline is repetitive. Standard click-macros and linear scripts break the moment the game disconnects, displays a `"Connection Lost"` or `"Reload"` popup, encounters a low-loot base, or restarts mid-session—either failing silently or clicking blindly and wasting troops, trophies, and gems.

RaidForge replaces fragile scripts with a stateful, node-based workflow graph where players can design, lock in, and queue multi-raid routines and village chores that survive crashes and network drops unattended.

---

## Core Capabilities

- **Visual Flow Builder:** Drag-and-drop node canvas to wire game triggers, conditional branches (loot thresholds, dead-base detection, trophy floors, army readiness, storage caps), multi-raid loops, delays, saved deployment patterns, and custom logic blocks.
- **Crash-Proof State Recovery:** Checkpoints workflow state after every step transition. If Wi-Fi drops, an emulator freezes, or the host restarts mid-queue (e.g., halfway through Raid #4 of 10), RaidForge reconciles persisted state with live screen context to resume from the exact step without re-running completed raids.
- **Idempotency Keys & Guardrails:** Executes irreversible actions with deterministic idempotency keys paired with hard safety limits (max raid count, minimum trophy floor, zero-gem-spend lock) to prevent duplicate troop deployments or accidental gem spending on retry.
- **Sandboxed Custom Logic:** Runs user-written loot-evaluation and targeting snippets inside an isolated sandbox so faulty scripts cannot crash the execution engine.
- **Live Tracker & Replay Suite:** Real-time execution board highlighting active, paused, and retried nodes, alongside raid-by-raid loot/trophy logs, step-by-step screenshot replay debugging, reusable farming/wall-dump templates, and webhook/Discord alerts.

---

## Example Multi-Raid Workflow

```text
1. Verify Army & Spells Ready
           │
           ▼
2. Search for Match ◄──────────────────────┐
           │                               │
           ▼                               │ (No)
3. Gold + Elixir > 800k & Dead Base? ──────┘
           │ (Yes)
           ▼
4. Execute Saved Deployment Pattern
           │
           ▼
5. Return Home & Retrain Army
           │
           ▼
6. Dump Excess Loot into Walls
           │
           ▼
7. Loop (10 Raids) ──► Resumes from last checkpoint on disconnect/restart
