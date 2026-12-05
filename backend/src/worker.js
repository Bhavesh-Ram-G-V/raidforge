import "dotenv/config";
import crypto from "crypto";
import { query, withTransaction } from "./db/index.js";
import { runMigrations } from "./db/migrate.js";
import { loadRegistry } from "./engine/nodes/registry.js";
import { seedDefaultWorkflow } from "./engine/defaultWorkflow.js";
import { recoverInterruptedRuns, claimNextRun } from "./engine/recovery.js";
import { executeRunDurably } from "./engine/runner.js";
import { appendRunEvent, notifyGameStateChanged } from "./engine/eventBus.js";

const WORKER_ID = `worker-${process.pid}-${crypto.randomBytes(2).toString("hex")}`;
const POLL_INTERVAL_MS = parseInt(process.env.WORKER_POLL_MS || "600", 10);
const HEARTBEAT_INTERVAL_MS = parseInt(process.env.WORKER_HEARTBEAT_MS || "600", 10);
const PRODUCTION_TICK_MS = parseInt(process.env.PRODUCTION_TICK_MS || "2000", 10);

let shuttingDown = false;
let activeRuns = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function upsertHeartbeat() {
  try {
    const res = await query(
      `INSERT INTO worker_status (worker_id, pid, status, last_heartbeat_at, started_at)
       VALUES ($1, $2, 'alive', now(), now())
       ON CONFLICT (worker_id) DO UPDATE
       SET last_heartbeat_at = now(), pid = $2
       RETURNING status`,
      [WORKER_ID, process.pid]
    );
    if (res.rows[0]?.status === "kill_requested") {
      console.error(`💥 [Worker ${WORKER_ID}] Crash/Kill chaos signal received! Terminating immediately...`);
      await query("UPDATE worker_status SET status = 'crashed' WHERE worker_id = $1", [WORKER_ID]);
      process.exit(1);
    }
  } catch (err) {
    console.error(`[Worker ${WORKER_ID}] Heartbeat error:`, err.message);
  }
}

async function tickCollectorProduction() {
  try {
    const res = await query("SELECT * FROM player_state WHERE id = 'default_player'");
    const player = res.rows[0];
    if (!player || player.wifi_disconnected) return;

    const collectors = Array.isArray(player.collectors) ? player.collectors : [];
    let changed = false;
    const elapsedSec = PRODUCTION_TICK_MS / 1000;

    const updated = collectors.map((c) => {
      const maxCap = Number(c.max_capacity || 2000);
      const current = Number(c.current_elixir || 0);
      const rate = Number(c.production_per_sec || 20);
      if (current >= maxCap) return c;
      const next = Math.min(maxCap, Math.round(current + rate * elapsedSec));
      if (next !== current) changed = true;
      return {
        ...c,
        current_elixir: next,
        is_full: next >= Math.floor(maxCap * 0.9),
      };
    });

    if (changed) {
      const up = await query(
        "UPDATE player_state SET collectors = $1::jsonb, updated_at = now() WHERE id = 'default_player' RETURNING *",
        [JSON.stringify(updated)]
      );
      await notifyGameStateChanged(up.rows[0], "collector_tick");
    }
  } catch (err) {
    // Ignore transient tick errors
  }
}

async function checkArmedIntervalWorkflows() {
  try {
    const pRes = await query(
      "SELECT subscription_tier, subscription_active, wifi_disconnected, elixir, elixir_storage_cap FROM player_state WHERE id = 'default_player'"
    );
    const player = pRes.rows[0];
    if (
      !player ||
      player.subscription_tier !== "pro" ||
      !player.subscription_active ||
      player.wifi_disconnected
    ) {
      return;
    }

    // Do not spam new interval runs if storage is completely full
    if (Number(player.elixir) >= Number(player.elixir_storage_cap)) {
      return;
    }

    const armedRes = await query(
      `SELECT w.id, w.active_version_id, w.graph, w.last_auto_run_at,
              (SELECT MAX(finished_at) FROM workflow_runs wr WHERE wr.workflow_id = w.id) AS last_finished_at,
              EXISTS(
                SELECT 1 FROM workflow_runs wr
                WHERE wr.workflow_id = w.id
                  AND wr.status IN ('CREATED','QUEUED','RUNNING','WAITING_TIMER','WAITING_AGENT','RECOVERY_REQUIRED','RECONCILING','PAUSED')
              ) AS has_active_run
       FROM workflows w
       WHERE w.interval_armed = true AND w.active_version_id IS NOT NULL`
    );

    for (const wf of armedRes.rows) {
      if (wf.has_active_run) continue;

      const nodes = wf.graph?.nodes || [];
      const edges = wf.graph?.edges || [];
      const triggerNode = nodes.find((n) => (n.data?.nodeName || n.type) === "coc_trigger");
      if (!triggerNode || triggerNode.data?.params?.mode !== "interval") {
        await query("UPDATE workflows SET interval_armed = false WHERE id = $1", [wf.id]);
        continue;
      }

      const intervalSec = Math.min(3600, Math.max(3, Number(triggerNode.data?.params?.intervalSeconds || 5)));
      const lastTs = Math.max(
        wf.last_auto_run_at ? new Date(wf.last_auto_run_at).getTime() : 0,
        wf.last_finished_at ? new Date(wf.last_finished_at).getTime() : 0
      );
      if (Date.now() - lastTs < intervalSec * 1000) continue;

      const targets = new Set(edges.map((e) => e.target));
      const entryNode = nodes.find((n) => !targets.has(n.id)) || nodes[0];

      await withTransaction(async (client) => {
        const ins = await client.query(
          `INSERT INTO workflow_runs (workflow_id, workflow_version_id, status, current_node_id, max_iterations, context_json)
           VALUES ($1, $2, 'QUEUED', $3, 10, '{"payload":{},"outputs":{}}'::jsonb)
           RETURNING *`,
          [wf.id, wf.active_version_id, entryNode?.id || null]
        );
        await client.query("UPDATE workflows SET last_auto_run_at = now() WHERE id = $1", [wf.id]);
        await appendRunEvent(
          ins.rows[0].id,
          "run.created",
          { workflowId: wf.id, autoInterval: true, intervalSeconds: intervalSec },
          client
        );
        await notifyGameStateChanged(null, "interval_run_queued", client);
      });
    }
  } catch (err) {
    console.error(`[Worker ${WORKER_ID}] Interval scheduler error:`, err.message);
  }
}

async function handleRunExecution(run, graph) {
  activeRuns++;
  try {
    await executeRunDurably(run.id, WORKER_ID, run.lease_version);
  } catch (err) {
    console.error(`[Worker ${WORKER_ID}] Run ${run.id} execution error:`, err);
  } finally {
    activeRuns--;
  }
}

async function startWorker() {
  console.log(`⚙️  [Worker ${WORKER_ID}] Starting durable worker process (PID ${process.pid})...`);
  await loadRegistry();
  await runMigrations();
  await seedDefaultWorkflow();

  // Clear stale 'kill_requested' statuses from previous dead workers
  await query("UPDATE worker_status SET status = 'dead' WHERE status IN ('alive', 'kill_requested')");
  await upsertHeartbeat();

  // Boot-time recovery of any interrupted runs!
  const recoveredOnBoot = await recoverInterruptedRuns(WORKER_ID);
  if (recoveredOnBoot.length) {
    console.log(
      `🔁 [Worker ${WORKER_ID}] Boot recovery claimed ${recoveredOnBoot.length} interrupted run(s):`,
      recoveredOnBoot.map((r) => `${r.id.slice(0, 8)}@node=${r.resumedAtNodeId}`)
    );
    for (const rec of recoveredOnBoot) {
      const r = await query(
        `SELECT wr.*, wv.graph_json
         FROM workflow_runs wr
         JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
         WHERE wr.id = $1`,
        [rec.id]
      );
      if (r.rows[0]) {
        handleRunExecution(r.rows[0], r.rows[0].graph_json);
      }
    }
  }

  const hbTimer = setInterval(upsertHeartbeat, HEARTBEAT_INTERVAL_MS);
  const prodTimer = setInterval(tickCollectorProduction, PRODUCTION_TICK_MS);

  const shutdown = async () => {
    shuttingDown = true;
    clearInterval(hbTimer);
    clearInterval(prodTimer);
    await query("UPDATE worker_status SET status = 'stopped' WHERE worker_id = $1", [WORKER_ID]).catch(() => {});
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  // Main durable claim + recovery loop
  while (!shuttingDown) {
    try {
      // 1. Check for expired leases / reconnected Wi-Fi runs
      const recList = await recoverInterruptedRuns(WORKER_ID);
      for (const rec of recList) {
        const r = await query(
          `SELECT wr.*, wv.graph_json
           FROM workflow_runs wr
           JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
           WHERE wr.id = $1`,
          [rec.id]
        );
        if (r.rows[0]) {
          handleRunExecution(r.rows[0], r.rows[0].graph_json);
        }
      }

      // 2. Enqueue due Automatic Interval workflows
      await checkArmedIntervalWorkflows();

      // 3. Claim next QUEUED or due WAITING_TIMER run
      if (activeRuns < 5) {
        const claimed = await claimNextRun(WORKER_ID);
        if (claimed) {
          handleRunExecution(claimed.run, claimed.graph);
          continue; // immediately check if more work is waiting
        }
      }
    } catch (err) {
      console.error(`[Worker ${WORKER_ID}] Loop error:`, err.message);
    }

    await sleep(POLL_INTERVAL_MS);
  }
}

startWorker().catch((err) => {
  console.error(`[Worker ${WORKER_ID}] Fatal startup error:`, err);
  process.exit(1);
});
