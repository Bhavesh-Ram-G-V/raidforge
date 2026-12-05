import { Router } from "express";
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import { query, withTransaction } from "../db/index.js";
import { appendRunEvent, notifyGameStateChanged } from "../engine/eventBus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();

// Toggle Wi-Fi disconnect chaos simulation
router.post("/wifi", async (req, res) => {
  try {
    const { disconnected } = req.body || {};
    const cur = await query("SELECT wifi_disconnected FROM player_state WHERE id = 'default_player'");
    const nextDisconnected =
      typeof disconnected === "boolean"
        ? disconnected
        : !Boolean(cur.rows[0]?.wifi_disconnected);

    const updated = await withTransaction(async (client) => {
      const p = await client.query(
        "UPDATE player_state SET wifi_disconnected = $1, updated_at = now() WHERE id = 'default_player' RETURNING *",
        [nextDisconnected]
      );

      if (nextDisconnected) {
        // Pause any RUNNING run cleanly at its current checkpoint
        const active = await client.query(
          `UPDATE workflow_runs
           SET status = 'WAITING_AGENT', lease_owner = NULL, lease_expires_at = NULL
           WHERE status = 'RUNNING'
           RETURNING id, current_node_id`
        );
        for (const r of active.rows) {
          await appendRunEvent(
            r.id,
            "agent.disconnected",
            { reason: "chaos_wifi_cut", pausedAtNodeId: r.current_node_id },
            client
          );
        }
      } else {
        // Notify timeline that Wi-Fi is back (worker recovery loop picks up WAITING_AGENT runs automatically)
        const waiting = await client.query(
          "SELECT id, current_node_id FROM workflow_runs WHERE status = 'WAITING_AGENT'"
        );
        for (const r of waiting.rows) {
          await appendRunEvent(
            r.id,
            "agent.reconnected",
            { reason: "wifi_restored", pendingNodeId: r.current_node_id },
            client
          );
        }
      }

      await notifyGameStateChanged(
        p.rows[0],
        nextDisconnected ? "wifi_disconnected" : "wifi_reconnected",
        client
      );
      return p.rows[0];
    });

    res.json({ player: updated, wifiDisconnected: nextDisconnected });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Crash / Kill Worker chaos trigger
router.post("/kill-worker", async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      // Prevent supervisor from auto-restarting until user explicitly clicks Restart Worker
      await client.query(
        `INSERT INTO worker_control (id, desired_state, updated_at)
         VALUES ('default', 'killed', now())
         ON CONFLICT (id) DO UPDATE SET desired_state = 'killed', updated_at = now()`
      );

      // Signal all alive workers to crash immediately on next heartbeat
      const killed = await client.query(
        "UPDATE worker_status SET status = 'kill_requested' WHERE status = 'alive' RETURNING worker_id, pid"
      );

      // Expire leases immediately and flag active runs RECOVERY_REQUIRED so restart picks up instantaneously
      const impacted = await client.query(
        `UPDATE workflow_runs
         SET status = 'RECOVERY_REQUIRED',
             lease_expires_at = now() - interval '1 second'
         WHERE status = 'RUNNING'
         RETURNING id, current_node_id, lease_owner, lease_version`
      );

      for (const r of impacted.rows) {
        await appendRunEvent(
          r.id,
          "worker.crashed",
          {
            previousLeaseOwner: r.lease_owner,
            leaseVersion: r.lease_version,
            interruptedAtNodeId: r.current_node_id,
            message: "Worker process killed mid-run! Checkpoint preserved in PostgreSQL.",
          },
          client
        );
      }

      await notifyGameStateChanged(null, "worker_killed", client);
      return { signaledWorkers: killed.rows, impactedRuns: impacted.rows };
    });

    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Restart Worker (sets desired_state = 'running' so supervisor respawns worker cleanly)
router.post("/restart-worker", async (req, res) => {
  try {
    await query(
      `INSERT INTO worker_control (id, desired_state, updated_at)
       VALUES ('default', 'running', now())
       ON CONFLICT (id) DO UPDATE SET desired_state = 'running', updated_at = now()`
    );

    const alive = await query(
      `SELECT worker_id, pid FROM worker_status
       WHERE status = 'alive' AND last_heartbeat_at > now() - interval '3 seconds'`
    );
    if (alive.rows.length) {
      return res.json({ alreadyRunning: true, worker: alive.rows[0] });
    }

    // If running outside Docker supervisor (e.g. local bare-metal), spawn if still not alive after 1s
    setTimeout(async () => {
      try {
        const recheck = await query(
          `SELECT 1 FROM worker_status WHERE status = 'alive' AND last_heartbeat_at > now() - interval '2 seconds'`
        );
        if (!recheck.rows.length) {
          const workerScript = path.resolve(__dirname, "../worker.js");
          const child = spawn(process.execPath, [workerScript], {
            cwd: path.resolve(__dirname, "../.."),
            detached: true,
            stdio: "ignore",
            env: process.env,
          });
          child.unref();
        }
      } catch {}
    }, 1000);

    await notifyGameStateChanged(null, "worker_restart_requested");
    res.json({ restarted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
