import { query, withTransaction } from "../db/index.js";
import { appendRunEvent, notifyGameStateChanged } from "./eventBus.js";

const LEASE_SECONDS = parseInt(process.env.RUN_LEASE_SECONDS || "10", 10);

function findEntryNodeId(graph) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  if (!nodes.length) return null;
  const targets = new Set(edges.map((e) => e.target));
  const root = nodes.find((n) => !targets.has(n.id));
  return (root || nodes[0]).id;
}

function findNextNodeId(graph, nodeId, branchHandle = null) {
  const edges = (graph?.edges || []).filter((e) => e.source === nodeId);
  if (!edges.length) return null;
  if (branchHandle) {
    const matched = edges.find((e) => e.sourceHandle === branchHandle);
    if (matched) return matched.target;
  }
  const nonLoop = edges.find((e) => e.sourceHandle !== "loop");
  return (nonLoop || edges[0]).target;
}

/**
 * Reconcile any unresolved action_intents (INTENT_CREATED) against live player_state
 * so a side effect that happened right before a crash is never executed twice.
 */
export async function reconcileActionIntents(client, run, graph) {
  const intentsRes = await client.query(
    `SELECT ai.*, ne.node_id, ne.node_type, ne.iteration_index
     FROM action_intents ai
     JOIN node_executions ne ON ne.id = ai.step_id
     WHERE ai.run_id = $1 AND ai.status = 'INTENT_CREATED'
     ORDER BY ai.created_at ASC`,
    [run.id]
  );

  if (!intentsRes.rows.length) return { reconciledCount: 0, contextUpdated: false };

  const playerRes = await client.query("SELECT * FROM player_state WHERE id = 'default_player'");
  const player = playerRes.rows[0];
  let context = run.context_json || { payload: {}, outputs: {} };
  if (!context.outputs) context.outputs = {};
  let nextNodeOverride = null;
  let reconciledCount = 0;

  for (const intent of intentsRes.rows) {
    if (intent.action_type === "coc_harvest_elixir") {
      const targetIds = intent.request_json?.targetCollectorIds || [];
      const collectors = Array.isArray(player?.collectors) ? player.collectors : [];
      const matching = collectors.filter((c) => targetIds.includes(c.id));
      const allAlreadyEmptied =
        matching.length > 0 && matching.every((c) => Number(c.current_elixir || 0) === 0);

      if (allAlreadyEmptied) {
        const resultPayload = {
          reconciled: true,
          alreadyApplied: true,
          harvestedCollectorIds: targetIds,
          message: "Collectors already emptied before crash — skipping duplicate harvest.",
        };
        await client.query(
          `UPDATE action_intents
           SET status = 'RECONCILED', result_json = $1::jsonb, resolved_at = now()
           WHERE id = $2`,
          [JSON.stringify(resultPayload), intent.id]
        );
        await client.query(
          `UPDATE node_executions
           SET status = 'SUCCEEDED', output_json = $1::jsonb, finished_at = now()
           WHERE id = $2`,
          [JSON.stringify(resultPayload), intent.step_id]
        );
        context.outputs[intent.node_id] = resultPayload;
        nextNodeOverride = findNextNodeId(graph, intent.node_id);
        await appendRunEvent(
          run.id,
          "action.reconciled",
          {
            intentId: intent.id,
            idempotencyKey: intent.idempotency_key,
            nodeId: intent.node_id,
            resolution: "already_applied_marked_succeeded",
          },
          client
        );
        reconciledCount++;
      } else {
        const resultPayload = {
          reconciled: true,
          alreadyApplied: false,
          message: "Action intent had not mutated village state — safe to execute.",
        };
        await client.query(
          `UPDATE action_intents
           SET status = 'RECONCILED', result_json = $1::jsonb, resolved_at = now()
           WHERE id = $2`,
          [JSON.stringify(resultPayload), intent.id]
        );
        await client.query(
          `UPDATE node_executions SET status = 'PENDING', finished_at = NULL WHERE id = $1`,
          [intent.step_id]
        );
        await appendRunEvent(
          run.id,
          "action.reconciled",
          {
            intentId: intent.id,
            idempotencyKey: intent.idempotency_key,
            nodeId: intent.node_id,
            resolution: "not_applied_safe_to_execute",
          },
          client
        );
        reconciledCount++;
      }
    }
  }

  if (nextNodeOverride !== undefined && nextNodeOverride !== null) {
    await client.query(
      `UPDATE workflow_runs SET context_json = $1::jsonb, current_node_id = $2 WHERE id = $3`,
      [JSON.stringify(context), nextNodeOverride, run.id]
    );
  } else if (reconciledCount > 0) {
    await client.query(
      `UPDATE workflow_runs SET context_json = $1::jsonb WHERE id = $2`,
      [JSON.stringify(context), run.id]
    );
  }

  return { reconciledCount, nextNodeOverride };
}

/**
 * Scan PostgreSQL for runs interrupted by worker crash, lease expiry, or Wi-Fi disconnect.
 * Reclaims them with a new fencing lease_version, reconciles intents, and resumes from current_node_id.
 */
export async function recoverInterruptedRuns(workerId) {
  const playerRes = await query("SELECT wifi_disconnected FROM player_state WHERE id = 'default_player'");
  const wifiDisconnected = Boolean(playerRes.rows[0]?.wifi_disconnected);

  return withTransaction(async (client) => {
    const statusesToRecover = wifiDisconnected
      ? ["RUNNING", "RECONCILING", "RECOVERY_REQUIRED"]
      : ["RUNNING", "RECONCILING", "RECOVERY_REQUIRED", "WAITING_AGENT"];

    const candidates = await client.query(
      `SELECT wr.*, wv.graph_json
       FROM workflow_runs wr
       JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
       WHERE (
         (wr.status = ANY($1::text[]) AND (wr.lease_expires_at IS NULL OR wr.lease_expires_at <= now() OR wr.status IN ('RECOVERY_REQUIRED', 'WAITING_AGENT')))
       )
       ORDER BY wr.created_at ASC
       FOR UPDATE OF wr SKIP LOCKED`,
      [statusesToRecover]
    );

    const recovered = [];

    for (const run of candidates.rows) {
      // If Wi-Fi is still disconnected and run is RUNNING/expired, move to WAITING_AGENT
      if (wifiDisconnected) {
        await client.query(
          `UPDATE workflow_runs
           SET status = 'WAITING_AGENT', lease_owner = NULL, lease_expires_at = NULL
           WHERE id = $1`,
          [run.id]
        );
        await appendRunEvent(
          run.id,
          "agent.disconnected",
          { reason: "wifi_disconnected", pausedAtNodeId: run.current_node_id },
          client
        );
        continue;
      }

      const prevOwner = run.lease_owner;
      const newLeaseVersion = Number(run.lease_version || 0) + 1;

      const updatedRes = await client.query(
        `UPDATE workflow_runs
         SET status = 'RECONCILING',
             lease_owner = $1,
             lease_expires_at = now() + ($2 || ' seconds')::interval,
             lease_version = $3
         WHERE id = $4
         RETURNING *`,
        [workerId, String(LEASE_SECONDS), newLeaseVersion, run.id]
      );
      const claimedRun = updatedRes.rows[0];

      // Inspect persisted completed steps so far
      const completedRes = await client.query(
        `SELECT node_id, node_type, iteration_index, status
         FROM node_executions
         WHERE run_id = $1 AND status = 'SUCCEEDED'
         ORDER BY iteration_index ASC, started_at ASC`,
        [run.id]
      );

      // Reset any in-flight RUNNING step (not yet committed) back to PENDING so it can resume cleanly
      await client.query(
        `UPDATE node_executions
         SET status = 'PENDING', finished_at = NULL
         WHERE run_id = $1 AND status = 'RUNNING'`,
        [run.id]
      );

      // Reconcile any uncertain action_intents
      const { nextNodeOverride } = await reconcileActionIntents(client, claimedRun, run.graph_json);

      // Determine exact node to resume from (never restart from Step 1 if Step 1 succeeded!)
      const resumeNodeId =
        nextNodeOverride !== null && nextNodeOverride !== undefined
          ? nextNodeOverride
          : claimedRun.current_node_id || findEntryNodeId(run.graph_json);

      await client.query(
        `UPDATE workflow_runs
         SET status = 'RUNNING',
             current_node_id = $1,
             lease_expires_at = now() + ($2 || ' seconds')::interval
         WHERE id = $3`,
        [resumeNodeId, String(LEASE_SECONDS), run.id]
      );

      await appendRunEvent(
        run.id,
        "run.recovery_started",
        {
          previousLeaseOwner: prevOwner,
          newLeaseOwner: workerId,
          newLeaseVersion,
          previousStatus: run.status,
          resumedAtNodeId: resumeNodeId,
          completedStepsSkipped: completedRes.rows.map((s) => ({
            nodeId: s.node_id,
            nodeType: s.node_type,
            iterationIndex: s.iteration_index,
          })),
        },
        client
      );

      recovered.push({
        id: run.id,
        leaseVersion: newLeaseVersion,
        resumedAtNodeId: resumeNodeId,
      });
    }

    return recovered;
  });
}

/**
 * Claim the next QUEUED or due WAITING_TIMER run using FOR UPDATE SKIP LOCKED.
 */
export async function claimNextRun(workerId) {
  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT wr.*, wv.graph_json
       FROM workflow_runs wr
       JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
       WHERE wr.status = 'QUEUED'
          OR (wr.status = 'WAITING_TIMER' AND wr.resume_at <= now())
       ORDER BY wr.created_at ASC
       LIMIT 1
       FOR UPDATE OF wr SKIP LOCKED`
    );

    if (!res.rows.length) return null;
    const run = res.rows[0];
    const wasTimer = run.status === "WAITING_TIMER";
    const newLeaseVersion = Number(run.lease_version || 0) + 1;
    const entryNodeId = run.current_node_id || findEntryNodeId(run.graph_json);

    const updated = await client.query(
      `UPDATE workflow_runs
       SET status = 'RUNNING',
           current_node_id = $1,
           lease_owner = $2,
           lease_expires_at = now() + ($3 || ' seconds')::interval,
           lease_version = $4,
           resume_at = NULL,
           started_at = COALESCE(started_at, now())
       WHERE id = $5
       RETURNING *`,
      [entryNodeId, workerId, String(LEASE_SECONDS), newLeaseVersion, run.id]
    );

    if (wasTimer) {
      await appendRunEvent(
        run.id,
        "run.timer_resumed",
        { workerId, leaseVersion: newLeaseVersion, resumedAtNodeId: entryNodeId },
        client
      );
    } else {
      await appendRunEvent(
        run.id,
        "run.started",
        { workerId, leaseVersion: newLeaseVersion, entryNodeId },
        client
      );
    }

    await notifyGameStateChanged(null, "run_started", client);

    return { run: updated.rows[0], graph: run.graph_json };
  });
}

export async function extendLease(runId, workerId, leaseVersion) {
  const res = await query(
    `UPDATE workflow_runs
     SET lease_expires_at = now() + ($1 || ' seconds')::interval
     WHERE id = $2 AND lease_owner = $3 AND lease_version = $4 AND status = 'RUNNING'
     RETURNING id`,
    [String(LEASE_SECONDS), runId, workerId, leaseVersion]
  );
  return res.rowCount > 0;
}
