import { Router } from "express";
import { query, withTransaction } from "../db/index.js";
import { appendRunEvent, subscribeRunEvents } from "../engine/eventBus.js";
import { recoverInterruptedRuns } from "../engine/recovery.js";

const router = Router();

router.get("/:runId", async (req, res) => {
  try {
    const runRes = await query(
      `SELECT wr.*, wv.version, wv.graph_json, wv.graph_hash
       FROM workflow_runs wr
       JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
       WHERE wr.id = $1`,
      [req.params.runId]
    );
    if (!runRes.rows.length) return res.status(404).json({ error: "Run not found" });

    const [stepsRes, intentsRes, eventsRes] = await Promise.all([
      query(
        "SELECT * FROM node_executions WHERE run_id = $1 ORDER BY iteration_index ASC, started_at ASC",
        [req.params.runId]
      ),
      query("SELECT * FROM action_intents WHERE run_id = $1 ORDER BY created_at ASC", [req.params.runId]),
      query("SELECT * FROM run_events WHERE run_id = $1 ORDER BY sequence ASC", [req.params.runId]),
    ]);

    res.json({
      run: runRes.rows[0],
      steps: stepsRes.rows,
      actionIntents: intentsRes.rows,
      events: eventsRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:runId/steps", async (req, res) => {
  try {
    const result = await query(
      "SELECT * FROM node_executions WHERE run_id = $1 ORDER BY iteration_index ASC, started_at ASC",
      [req.params.runId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SSE endpoint for real-time node highlighting and recovery timeline updates
router.get("/:runId/events", async (req, res) => {
  const { runId } = req.params;
  const afterSeq = parseInt(req.query.afterSequence || req.headers["last-event-id"] || "0", 10) || 0;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  try {
    // Replay missed events since afterSequence
    const backlog = await query(
      "SELECT * FROM run_events WHERE run_id = $1 AND sequence > $2 ORDER BY sequence ASC",
      [runId, afterSeq]
    );
    for (const ev of backlog.rows) {
      res.write(`id: ${ev.sequence}\n`);
      res.write(`event: ${ev.event_type}\n`);
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    }
  } catch {
    // ignore
  }

  const unsub = subscribeRunEvents(runId, (ev) => {
    try {
      res.write(`id: ${ev.sequence}\n`);
      res.write(`event: ${ev.event_type}\n`);
      res.write(`data: ${JSON.stringify(ev)}\n\n`);
    } catch {
      // ignore
    }
  });

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      // ignore
    }
  }, 15000);

  req.on("close", () => {
    unsub();
    clearInterval(keepAlive);
  });
});

router.post("/:runId/pause", async (req, res) => {
  try {
    const updated = await withTransaction(async (client) => {
      const r = await client.query(
        `UPDATE workflow_runs
         SET status = 'PAUSED', lease_owner = NULL, lease_expires_at = NULL
         WHERE id = $1 AND status IN ('QUEUED', 'RUNNING', 'WAITING_TIMER', 'WAITING_AGENT')
         RETURNING *`,
        [req.params.runId]
      );
      if (r.rows[0]) {
        await appendRunEvent(req.params.runId, "run.paused", {}, client);
      }
      return r.rows[0];
    });
    if (!updated) return res.status(404).json({ error: "Run cannot be paused in its current state" });
    res.json({ run: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:runId/resume", async (req, res) => {
  try {
    const updated = await withTransaction(async (client) => {
      const r = await client.query(
        `UPDATE workflow_runs
         SET status = 'QUEUED', resume_at = NULL
         WHERE id = $1 AND status IN ('PAUSED', 'WAITING_AGENT', 'RECOVERY_REQUIRED')
         RETURNING *`,
        [req.params.runId]
      );
      if (r.rows[0]) {
        await appendRunEvent(req.params.runId, "run.resumed", { resumedAtNodeId: r.rows[0].current_node_id }, client);
      }
      return r.rows[0];
    });
    if (!updated) return res.status(404).json({ error: "Run cannot be resumed in its current state" });
    res.json({ run: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:runId/stop", async (req, res) => {
  try {
    const updated = await withTransaction(async (client) => {
      const r = await client.query(
        `UPDATE workflow_runs
         SET status = 'STOPPED', lease_owner = NULL, lease_expires_at = NULL, finished_at = now()
         WHERE id = $1 AND status NOT IN ('SUCCEEDED', 'FAILED', 'STOPPED')
         RETURNING *`,
        [req.params.runId]
      );
      if (r.rows[0]) {
        await client.query("UPDATE workflows SET interval_armed = false WHERE id = $1", [
          r.rows[0].workflow_id,
        ]);
        await appendRunEvent(req.params.runId, "run.stopped", {}, client);
      }
      return r.rows[0];
    });
    if (!updated) return res.status(404).json({ error: "Run already terminal or not found" });
    res.json({ run: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/:runId/reconcile", async (req, res) => {
  try {
    const recovered = await recoverInterruptedRuns("manual-reconcile");
    res.json({ recovered });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
