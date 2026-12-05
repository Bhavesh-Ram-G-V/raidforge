import { getNode } from "./nodes/registry.js";
import { getCredentialsForNode } from "./credentials.js";
import { query, withTransaction } from "../db/index.js";
import { appendRunEvent, notifyGameStateChanged } from "./eventBus.js";
import { extendLease } from "./recovery.js";

const LEASE_SECONDS = parseInt(process.env.RUN_LEASE_SECONDS || "10", 10);
const STEP_DELAY_MS = parseInt(process.env.STEP_DELAY_MS || "1100", 10);
const HARD_MAX_ITERATIONS = parseInt(process.env.MAX_RUN_ITERATIONS || "50", 10);

const AGENT_DEPENDENT_NODES = new Set([
  "coc_locate_collectors",
  "coc_check_collector_full",
  "coc_harvest_elixir",
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatDate(date, fmt) {
  const pad = (n) => String(n).padStart(2, "0");
  const map = { YYYY: date.getFullYear(), MM: pad(date.getMonth() + 1), DD: pad(date.getDate()) };
  return fmt ? fmt.replace(/YYYY|MM|DD/g, (k) => map[k]) : date.toISOString().split("T")[0];
}

function resolveExpressions(template, context) {
  if (typeof template === "string") {
    return template.replace(/\{\{([^}]+)\}\}/g, (_, expr) => {
      const trimmed = expr.trim();
      if (trimmed === "$today") return formatDate(new Date(), "YYYY-MM-DD");
      if (trimmed === "$yesterday") {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return formatDate(d, "YYYY-MM-DD");
      }
      const fallbackMatch = trimmed.match(/^(.+?)\s*\|\|\s*['"](.*)['"]$/);
      let pathStr = trimmed;
      let fallbackVal;
      if (fallbackMatch) {
        pathStr = fallbackMatch[1].trim();
        fallbackVal = fallbackMatch[2];
      }
      const value = pathStr.split(".").reduce((obj, key) => obj?.[key], context);
      if (value !== undefined && value !== null && value !== "") {
        return typeof value === "object" ? JSON.stringify(value) : String(value);
      }
      return fallbackVal !== undefined ? fallbackVal : "";
    });
  }
  if (Array.isArray(template)) return template.map((v) => resolveExpressions(v, context));
  if (template && typeof template === "object") {
    return Object.fromEntries(
      Object.entries(template).map(([k, v]) => [k, resolveExpressions(v, context)])
    );
  }
  return template;
}

/**
 * Find nodes exclusively reachable from the unselected branch so they can be marked SKIPPED.
 */
function findSkippedBranchNodes(graph, decisionNodeId, selectedHandle) {
  const edges = graph?.edges || [];
  const selectedTargets = new Set(
    edges.filter((e) => e.source === decisionNodeId && e.sourceHandle === selectedHandle).map((e) => e.target)
  );
  const unselectedTargets = edges
    .filter((e) => e.source === decisionNodeId && e.sourceHandle !== selectedHandle)
    .map((e) => e.target);

  const collectReachable = (starts) => {
    const visited = new Set();
    const q = [...starts];
    while (q.length) {
      const id = q.shift();
      if (visited.has(id) || id === decisionNodeId) continue;
      visited.add(id);
      for (const e of edges) {
        if (e.source === id && e.sourceHandle !== "loop") {
          q.push(e.target);
        }
      }
    }
    return visited;
  };

  const selectedReach = collectReachable([...selectedTargets]);
  const unselectedReach = collectReachable(unselectedTargets);
  return [...unselectedReach].filter((id) => !selectedReach.has(id));
}

function resolveNextNode(graph, currentNode, output) {
  const edges = (graph?.edges || []).filter((e) => e.source === currentNode.id);
  if (!edges.length) return null;

  if (output?.branchHandle) {
    const branchEdge = edges.find((e) => e.sourceHandle === output.branchHandle);
    if (branchEdge) return branchEdge.target;
  }

  if (output?.__control === "REPEAT") {
    if (output.targetNodeId) return output.targetNodeId;
    const loopEdge = edges.find((e) => e.sourceHandle === "loop");
    if (loopEdge) return loopEdge.target;
  }

  if (output?.__control === "DONE") {
    const doneEdge = edges.find((e) => e.sourceHandle === "done");
    return doneEdge ? doneEdge.target : null;
  }

  const normalEdge = edges.find((e) => e.sourceHandle !== "loop");
  return (normalEdge || edges[0])?.target || null;
}

/**
 * Durable step-by-step execution loop for a claimed workflow_run.
 * Persists every node's result and context_json to PostgreSQL before moving to the next node.
 */
export async function executeRunDurably(runId, workerId, leaseVersion, opts = {}) {
  const runRes = await query(
    `SELECT wr.*, wv.graph_json
     FROM workflow_runs wr
     JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
     WHERE wr.id = $1`,
    [runId]
  );

  if (!runRes.rows.length) return { status: "NOT_FOUND" };
  let run = runRes.rows[0];
  const graph = run.graph_json;
  const nodes = graph?.nodes || [];

  if (!nodes.length) {
    await query(
      "UPDATE workflow_runs SET status = 'FAILED', error_message = 'No nodes in workflow', finished_at = now() WHERE id = $1",
      [runId]
    );
    return { status: "FAILED" };
  }

  let context = run.context_json || { payload: {}, outputs: {} };
  if (!context.outputs) context.outputs = {};
  if (!context.payload) context.payload = {};

  let currentNodeId = run.current_node_id;
  let iterationIndex = Number(run.iteration_index || 0);

  while (currentNodeId) {
    // 1. Verify lease fencing + cooperative pause/stop + Wi-Fi state
    const checkRes = await query(
      `SELECT wr.status, wr.lease_owner, wr.lease_version, ps.wifi_disconnected
       FROM workflow_runs wr
       CROSS JOIN player_state ps
       WHERE wr.id = $1 AND ps.id = 'default_player'`,
      [runId]
    );
    const liveState = checkRes.rows[0];
    if (!liveState) return { status: "ABORTED" };

    if (
      liveState.lease_owner !== workerId ||
      Number(liveState.lease_version) !== Number(leaseVersion)
    ) {
      console.warn(`[Runner] Stale lease detected for run ${runId} (worker=${workerId}, v=${leaseVersion})`);
      return { status: "STALE_LEASE" };
    }

    if (liveState.status === "PAUSED" || liveState.status === "STOPPED") {
      await query(
        "UPDATE workflow_runs SET lease_owner = NULL, lease_expires_at = NULL WHERE id = $1",
        [runId]
      );
      return { status: liveState.status };
    }

    const nodeDef = nodes.find((n) => n.id === currentNodeId);
    if (!nodeDef) {
      await query(
        `UPDATE workflow_runs SET status = 'FAILED', error_message = $1, finished_at = now(), lease_owner = NULL WHERE id = $2`,
        [`Node ${currentNodeId} not found in graph`, runId]
      );
      await appendRunEvent(runId, "run.failed", { error: `Node ${currentNodeId} not found` });
      return { status: "FAILED" };
    }

    const nodeType = nodeDef.data?.nodeName || nodeDef.type;
    const displayName = nodeDef.data?.displayName || nodeType;

    // 2. If Wi-Fi is disconnected and node requires live game agent access, pause safely at currentNodeId!
    if (liveState.wifi_disconnected && AGENT_DEPENDENT_NODES.has(nodeType)) {
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE workflow_runs
           SET status = 'WAITING_AGENT',
               current_node_id = $1,
               lease_owner = NULL,
               lease_expires_at = NULL
           WHERE id = $2 AND lease_owner = $3 AND lease_version = $4`,
          [currentNodeId, runId, workerId, leaseVersion]
        );
        await appendRunEvent(
          runId,
          "agent.disconnected",
          {
            nodeId: currentNodeId,
            nodeType,
            displayName,
            iterationIndex,
            message: "Wi-Fi disconnected before step — waiting at persisted checkpoint",
          },
          client
        );
      });
      return { status: "WAITING_AGENT" };
    }

    // 3. Guard against duplicate execution if this exact (run, node, iteration) already SUCCEEDED!
    const existingStep = await query(
      `SELECT * FROM node_executions
       WHERE run_id = $1 AND node_id = $2 AND iteration_index = $3 AND status = 'SUCCEEDED'
       ORDER BY attempt DESC LIMIT 1`,
      [runId, currentNodeId, iterationIndex]
    );
    if (existingStep.rows.length) {
      const savedOutput = existingStep.rows[0].output_json || {};
      context.outputs[currentNodeId] = savedOutput;
      const skipNextId = resolveNextNode(graph, nodeDef, savedOutput);
      await query(
        "UPDATE workflow_runs SET current_node_id = $1, context_json = $2::jsonb WHERE id = $3 AND lease_owner = $4 AND lease_version = $5",
        [skipNextId, JSON.stringify(context), runId, workerId, leaseVersion]
      );
      currentNodeId = skipNextId;
      continue;
    }

    const plugin = getNode(nodeType);
    if (!plugin) {
      await query(
        `UPDATE workflow_runs SET status = 'FAILED', error_message = $1, finished_at = now(), lease_owner = NULL WHERE id = $2`,
        [`Unknown node type: ${nodeType}`, runId]
      );
      await appendRunEvent(runId, "run.failed", { error: `Unknown node type: ${nodeType}` });
      return { status: "FAILED" };
    }

    // 4. Build step inputs from incoming edges + persisted context.outputs
    const inputEdges = (graph.edges || []).filter((e) => e.target === currentNodeId);
    const inputs = {};
    for (const edge of inputEdges) {
      if (context.outputs[edge.source] !== undefined) {
        inputs[edge.sourceHandle || edge.source] = context.outputs[edge.source];
      }
    }

    const evalContext = {
      payload: context.payload,
      inputs,
      outputs: context.outputs,
    };

    const rawParams = nodeDef.data?.params || {};
    const resolvedParams = {};
    for (const [k, v] of Object.entries(rawParams)) {
      resolvedParams[k] = resolveExpressions(v, evalContext);
    }

    // 5. Commit step RUNNING record BEFORE executing side effects
    const stepRow = await withTransaction(async (client) => {
      const leaseOk = await client.query(
        `UPDATE workflow_runs
         SET current_node_id = $1,
             lease_expires_at = now() + ($2 || ' seconds')::interval
         WHERE id = $3 AND lease_owner = $4 AND lease_version = $5 AND status = 'RUNNING'
         RETURNING id`,
        [currentNodeId, String(LEASE_SECONDS), runId, workerId, leaseVersion]
      );
      if (!leaseOk.rowCount) {
        throw Object.assign(new Error("Stale lease while starting step"), { code: "STALE_LEASE" });
      }

      const existingPending = await client.query(
        `SELECT id, attempt FROM node_executions
         WHERE run_id = $1 AND node_id = $2 AND iteration_index = $3 AND status = 'PENDING'
         ORDER BY attempt DESC LIMIT 1`,
        [runId, currentNodeId, iterationIndex]
      );

      let step;
      if (existingPending.rows.length) {
        const up = await client.query(
          `UPDATE node_executions
           SET status = 'RUNNING', input_json = $1::jsonb, started_at = now()
           WHERE id = $2
           RETURNING *`,
          [JSON.stringify(inputs), existingPending.rows[0].id]
        );
        step = up.rows[0];
      } else {
        const attRes = await client.query(
          `SELECT COALESCE(MAX(attempt), 0) + 1 AS next_attempt
           FROM node_executions
           WHERE run_id = $1 AND node_id = $2 AND iteration_index = $3`,
          [runId, currentNodeId, iterationIndex]
        );
        const attempt = attRes.rows[0].next_attempt;
        const ins = await client.query(
          `INSERT INTO node_executions (run_id, node_id, node_type, iteration_index, status, attempt, input_json)
           VALUES ($1, $2, $3, $4, 'RUNNING', $5, $6::jsonb)
           RETURNING *`,
          [runId, currentNodeId, nodeType, iterationIndex, attempt, JSON.stringify(inputs)]
        );
        step = ins.rows[0];
      }

      await appendRunEvent(
        runId,
        "step.started",
        {
          stepId: step.id,
          nodeId: currentNodeId,
          nodeType,
          displayName,
          iterationIndex,
          attempt: step.attempt,
        },
        client
      );
      await notifyGameStateChanged(null, "step_started", client);
      return step;
    });

    // Observable step delay so UI SSE highlights & chaos demo triggers can be seen clearly
    const paceMs = opts.stepDelayMs !== undefined ? opts.stepDelayMs : STEP_DELAY_MS;
    if (paceMs > 0 && nodeType.startsWith("coc_")) {
      await sleep(paceMs);
    }

    // Re-check Wi-Fi & lease right after pace delay before executing node logic
    const postPace = await query(
      `SELECT wr.status, wr.lease_owner, wr.lease_version, ps.wifi_disconnected
       FROM workflow_runs wr
       CROSS JOIN player_state ps
       WHERE wr.id = $1 AND ps.id = 'default_player'`,
      [runId]
    );
    const afterState = postPace.rows[0];
    if (
      !afterState ||
      afterState.lease_owner !== workerId ||
      Number(afterState.lease_version) !== Number(leaseVersion)
    ) {
      return { status: "STALE_LEASE" };
    }
    if (afterState.wifi_disconnected && AGENT_DEPENDENT_NODES.has(nodeType)) {
      await withTransaction(async (client) => {
        await client.query("UPDATE node_executions SET status = 'PENDING' WHERE id = $1", [stepRow.id]);
        await client.query(
          `UPDATE workflow_runs
           SET status = 'WAITING_AGENT', current_node_id = $1, lease_owner = NULL, lease_expires_at = NULL
           WHERE id = $2`,
          [currentNodeId, runId]
        );
        await appendRunEvent(
          runId,
          "agent.disconnected",
          {
            nodeId: currentNodeId,
            nodeType,
            displayName,
            iterationIndex,
            message: "Wi-Fi lost mid-step — checkpointed for automatic resume on reconnect",
          },
          client
        );
      });
      return { status: "WAITING_AGENT" };
    }

    // 6. Execute the node plugin
    let credentials = null;
    if (plugin.credentials?.length) {
      credentials = await getCredentialsForNode(nodeType, plugin.credentials[0].name);
    }

    let output;
    try {
      output = await plugin.execute(
        {
          ...evalContext,
          runId,
          stepId: stepRow.id,
          nodeId: currentNodeId,
          iterationIndex,
          maxIterations: Math.min(Number(run.max_iterations || 10), HARD_MAX_ITERATIONS),
          workerId,
          leaseVersion,
        },
        resolvedParams,
        credentials
      );
    } catch (err) {
      const errorMessage = err.message || String(err);
      const isSafety = err.code === "SAFETY_POLICY_VIOLATION";
      await withTransaction(async (client) => {
        await client.query(
          `UPDATE node_executions
           SET status = 'FAILED', error_json = $1::jsonb, finished_at = now()
           WHERE id = $2`,
          [JSON.stringify({ code: err.code || "STEP_ERROR", message: errorMessage }), stepRow.id]
        );
        await client.query(
          `UPDATE workflow_runs
           SET status = 'FAILED', error_message = $1, finished_at = now(), lease_owner = NULL, lease_expires_at = NULL
           WHERE id = $2`,
          [errorMessage, runId]
        );
        if (isSafety) {
          await appendRunEvent(
            runId,
            "safety.rejected",
            { nodeId: currentNodeId, nodeType, reason: errorMessage },
            client
          );
        }
        await appendRunEvent(
          runId,
          "run.failed",
          { nodeId: currentNodeId, nodeType, error: errorMessage, code: err.code || "STEP_ERROR" },
          client
        );
      });
      return { status: "FAILED", error: errorMessage };
    }

    // 7. Handle Durable Timer (coc_delay) — non-blocking!
    if (output?.__control === "WAIT_TIMER") {
      const nextNodeId = resolveNextNode(graph, nodeDef, output);
      await withTransaction(async (client) => {
        const stillMine = await client.query(
          "SELECT 1 FROM workflow_runs WHERE id = $1 AND lease_owner = $2 AND lease_version = $3",
          [runId, workerId, leaseVersion]
        );
        if (!stillMine.rowCount) {
          throw Object.assign(new Error("Stale lease on timer commit"), { code: "STALE_LEASE" });
        }

        context.outputs[currentNodeId] = output;
        await client.query(
          `UPDATE node_executions SET status = 'SUCCEEDED', output_json = $1::jsonb, finished_at = now() WHERE id = $2`,
          [JSON.stringify(output), stepRow.id]
        );
        await client.query(
          `UPDATE workflow_runs
           SET status = 'WAITING_TIMER',
               resume_at = $1::timestamptz,
               current_node_id = $2,
               context_json = $3::jsonb,
               lease_owner = NULL,
               lease_expires_at = NULL
           WHERE id = $4`,
          [output.resumeAt, nextNodeId, JSON.stringify(context), runId]
        );
        await appendRunEvent(
          runId,
          "step.succeeded",
          { stepId: stepRow.id, nodeId: currentNodeId, nodeType, iterationIndex, outputSummary: output, nextNodeId },
          client
        );
        await appendRunEvent(
          runId,
          "run.timer_scheduled",
          { nodeId: currentNodeId, delayMs: output.delayMs, resumeAt: output.resumeAt, nextNodeId },
          client
        );
      });
      return { status: "WAITING_TIMER" };
    }

    // 8. Handle Branching & Repeat Iteration progression
    let nextNodeId = resolveNextNode(graph, nodeDef, output);
    let nextIteration = iterationIndex;

    if (output?.__control === "REPEAT") {
      nextIteration = iterationIndex + 1;
      // Clear per-iteration outputs for nodes inside the loop so fresh observations run next iteration
      if (nextNodeId) {
        delete context.outputs[nextNodeId];
      }
    }

    // 9. Commit step completion + checkpoint in a single ACID transaction
    await withTransaction(async (client) => {
      const stillMine = await client.query(
        "SELECT 1 FROM workflow_runs WHERE id = $1 AND lease_owner = $2 AND lease_version = $3",
        [runId, workerId, leaseVersion]
      );
      if (!stillMine.rowCount) {
        throw Object.assign(new Error("Stale lease on step commit"), { code: "STALE_LEASE" });
      }

      context.outputs[currentNodeId] = output;
      if (output?.branchHandle) {
        context.branchSelected = { ...(context.branchSelected || {}), [currentNodeId]: output.branchHandle };
      }

      await client.query(
        `UPDATE node_executions
         SET status = 'SUCCEEDED', output_json = $1::jsonb, finished_at = now()
         WHERE id = $2`,
        [JSON.stringify(output), stepRow.id]
      );

      // Mark unselected branch nodes as SKIPPED
      if (output?.branchHandle) {
        const skippedIds = findSkippedBranchNodes(graph, currentNodeId, output.branchHandle);
        for (const skippedId of skippedIds) {
          const skippedNode = nodes.find((n) => n.id === skippedId);
          await client.query(
            `INSERT INTO node_executions (run_id, node_id, node_type, iteration_index, status, attempt, output_json, finished_at)
             VALUES ($1, $2, $3, $4, 'SKIPPED', 1, $5::jsonb, now())
             ON CONFLICT (run_id, node_id, iteration_index, attempt) DO UPDATE SET status = 'SKIPPED', finished_at = now()`,
            [
              runId,
              skippedId,
              skippedNode?.data?.nodeName || skippedNode?.type || "",
              iterationIndex,
              JSON.stringify({ skippedBecause: `${currentNodeId} took ${output.branchHandle}` }),
            ]
          );
          await appendRunEvent(
            runId,
            "step.skipped",
            { nodeId: skippedId, iterationIndex, branchSource: currentNodeId, selectedBranch: output.branchHandle },
            client
          );
        }
      }

      await client.query(
        `UPDATE workflow_runs
         SET context_json = $1::jsonb,
             current_node_id = $2,
             iteration_index = $3,
             lease_expires_at = now() + ($4 || ' seconds')::interval
         WHERE id = $5`,
        [JSON.stringify(context), nextNodeId, nextIteration, String(LEASE_SECONDS), runId]
      );

      await appendRunEvent(
        runId,
        "step.succeeded",
        {
          stepId: stepRow.id,
          nodeId: currentNodeId,
          nodeType,
          displayName,
          iterationIndex,
          outputSummary: output,
          nextNodeId,
        },
        client
      );
    });

    await extendLease(runId, workerId, leaseVersion);
    iterationIndex = nextIteration;
    currentNodeId = nextNodeId;
  }

  // 10. Workflow complete!
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE workflow_runs
       SET status = 'SUCCEEDED',
           current_node_id = NULL,
           lease_owner = NULL,
           lease_expires_at = NULL,
           finished_at = now()
       WHERE id = $1 AND lease_owner = $2 AND lease_version = $3`,
      [runId, workerId, leaseVersion]
    );
    await appendRunEvent(
      runId,
      "run.completed",
      { iterationIndex, summary: context.outputs },
      client
    );
    await notifyGameStateChanged(null, "run_completed", client);
  });

  return { status: "SUCCEEDED", outputs: context.outputs };
}

/**
 * Legacy helper kept for backward compatibility if any caller invokes executeWorkflow synchronously.
 */
export async function executeWorkflow(graph, triggerPayload = {}) {
  return { success: true, results: [], payload: triggerPayload, graphNodes: graph?.nodes?.length || 0 };
}

export { executeWorkflow as executeWorkflowGraph };
