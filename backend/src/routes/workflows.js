import { Router } from "express";
import { query, withTransaction } from "../db/index.js";
import { getNode } from "../engine/nodes/registry.js";
import {
  DEFAULT_TENANT_ID,
  DEFAULT_WORKFLOW_ID,
  createWorkflowVersion,
  resetDefaultWorkflow,
  seedDefaultWorkflow,
} from "../engine/defaultWorkflow.js";
import { appendRunEvent, notifyGameStateChanged } from "../engine/eventBus.js";

const router = Router();
const HARD_MAX_ITERATIONS = parseInt(process.env.MAX_RUN_ITERATIONS || "50", 10);

function validateGraph(graph) {
  const errors = [];
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];

  if (!Array.isArray(nodes) || !nodes.length) {
    errors.push("Workflow graph must contain at least one node.");
    return { valid: false, errors };
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  for (const node of nodes) {
    const type = node.data?.nodeName || node.type;
    const plugin = getNode(type);
    if (!plugin) {
      errors.push(`Unsupported node type: "${type}" on node ${node.id}`);
    }
    if (type === "coc_harvest_elixir" && Number(node.data?.params?.gemCost || 0) > 0) {
      errors.push(`Safety Policy violation on ${node.id}: Zero-Gem-Spend Lock forbids gemCost > 0.`);
    }
    if (type === "coc_repeat") {
      const maxIter = Number(node.data?.params?.maxIterations || 10);
      if (!Number.isFinite(maxIter) || maxIter < 1 || maxIter > HARD_MAX_ITERATIONS) {
        errors.push(`Repeat node ${node.id} maxIterations must be between 1 and ${HARD_MAX_ITERATIONS}.`);
      }
    }
  }

  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      errors.push(`Edge ${edge.id} references missing source or target node.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

// ─── Default CoC Workflow ─────────────────────────────────────────────────────
router.get("/default", async (req, res) => {
  try {
    const wf = await seedDefaultWorkflow();
    res.json(wf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/default/reset", async (req, res) => {
  try {
    const wf = await resetDefaultWorkflow();
    res.json(wf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Workflows CRUD ───────────────────────────────────────────────────────────
router.get("/", async (req, res) => {
  const result = await query(
    "SELECT id, name, graph, active_version_id, is_default, created_at, updated_at FROM workflows ORDER BY is_default DESC, updated_at DESC"
  );
  res.json(result.rows);
});

router.get("/:id", async (req, res) => {
  const result = await query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: "Workflow not found" });
  res.json(result.rows[0]);
});

router.post("/", async (req, res) => {
  const { name, graph } = req.body || {};
  const initialGraph = graph || { nodes: [], edges: [] };
  const wf = await withTransaction(async (client) => {
    const ins = await client.query(
      "INSERT INTO workflows (name, graph, tenant_id) VALUES ($1, $2::jsonb, $3) RETURNING *",
      [name || "Untitled Clash Workflow", JSON.stringify(initialGraph), DEFAULT_TENANT_ID]
    );
    await createWorkflowVersion(ins.rows[0].id, initialGraph, client);
    const full = await client.query("SELECT * FROM workflows WHERE id = $1", [ins.rows[0].id]);
    return full.rows[0];
  });
  res.status(201).json(wf);
});

router.put("/:id", async (req, res) => {
  const { name, graph } = req.body || {};
  const updated = await withTransaction(async (client) => {
    const cur = await client.query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
    if (!cur.rows.length) return null;

    const nextGraph = graph || cur.rows[0].graph;
    if (name) {
      await client.query("UPDATE workflows SET name = $1, updated_at = now() WHERE id = $2", [
        name.trim(),
        req.params.id,
      ]);
    }
    if (graph) {
      await createWorkflowVersion(req.params.id, nextGraph, client);
    }
    const full = await client.query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
    return full.rows[0];
  });

  if (!updated) return res.status(404).json({ error: "Workflow not found" });
  res.json(updated);
});

router.patch("/:id/rename", async (req, res) => {
  const { name } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: "Name is required" });
  const result = await query(
    "UPDATE workflows SET name = $1, updated_at = now() WHERE id = $2 RETURNING id, name, updated_at",
    [name.trim(), req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: "Workflow not found" });
  res.json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  if (req.params.id === DEFAULT_WORKFLOW_ID) {
    return res.status(400).json({ error: "Default workflow cannot be deleted; use Reset instead." });
  }
  await query("DELETE FROM workflows WHERE id = $1", [req.params.id]);
  res.status(204).end();
});

router.post("/:id/validate", async (req, res) => {
  const wfRes = await query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
  if (!wfRes.rows.length) return res.status(404).json({ error: "Workflow not found" });
  const graph = req.body?.graph || wfRes.rows[0].graph;
  const validation = validateGraph(graph);
  res.status(validation.valid ? 200 : 400).json(validation);
});

// ─── Create Durable Workflow Run (Subscription-Gated!) ───────────────────────
async function createDurableRun(req, res) {
  try {
    // 1. Enforce Pro Subscription gate server-side
    const playerRes = await query(
      "SELECT subscription_tier, subscription_active FROM player_state WHERE id = 'default_player'"
    );
    const player = playerRes.rows[0];
    if (!player || player.subscription_tier !== "pro" || !player.subscription_active) {
      return res.status(403).json({
        code: "PRO_SUBSCRIPTION_REQUIRED",
        message: "Pro Commander subscription is required to run background automation workflows and crash auto-resume.",
      });
    }

    const wfRes = await query("SELECT * FROM workflows WHERE id = $1", [req.params.id]);
    if (!wfRes.rows.length) return res.status(404).json({ error: "Workflow not found" });
    const wf = wfRes.rows[0];

    const graphToRun = req.body?.graph || wf.graph;
    const validation = validateGraph(graphToRun);
    if (!validation.valid) {
      return res.status(400).json({ code: "INVALID_WORKFLOW", errors: validation.errors });
    }

    const run = await withTransaction(async (client) => {
      let versionId = wf.active_version_id;
      if (req.body?.graph || !versionId) {
        const ver = await createWorkflowVersion(wf.id, graphToRun, client);
        versionId = ver.id;
      }

      const nodes = graphToRun.nodes || [];
      const edges = graphToRun.edges || [];
      const targets = new Set(edges.map((e) => e.target));
      const entryNode = nodes.find((n) => !targets.has(n.id)) || nodes[0];

      const maxIterations = Math.min(
        HARD_MAX_ITERATIONS,
        Math.max(1, Number(graphToRun?.settings?.maxIterations || 10))
      );

      // If coc_trigger is set to 'interval', arm durable interval auto-execution
      const triggerNode = nodes.find((n) => (n.data?.nodeName || n.type) === "coc_trigger");
      const isInterval = triggerNode?.data?.params?.mode === "interval";
      await client.query(
        "UPDATE workflows SET interval_armed = $1, last_auto_run_at = now() WHERE id = $2",
        [isInterval, wf.id]
      );

      const ins = await client.query(
        `INSERT INTO workflow_runs (workflow_id, workflow_version_id, status, current_node_id, max_iterations, context_json)
         VALUES ($1, $2, 'QUEUED', $3, $4, $5::jsonb)
         RETURNING *`,
        [
          wf.id,
          versionId,
          entryNode?.id || null,
          maxIterations,
          JSON.stringify({ payload: req.body?.payload || {}, outputs: {} }),
        ]
      );

      const createdRun = ins.rows[0];
      await appendRunEvent(
        createdRun.id,
        "run.created",
        { workflowId: wf.id, workflowVersionId: versionId, entryNodeId: entryNode?.id || null },
        client
      );
      await notifyGameStateChanged(null, "run_queued", client);
      return createdRun;
    });

    res.status(201).json({ runId: run.id, executionId: run.id, run, status: run.status });
  } catch (err) {
    console.error("Failed to create run:", err);
    res.status(500).json({ error: err.message });
  }
}

router.post("/:id/runs", createDurableRun);
router.post("/:id/execute", createDurableRun);

router.post("/:id/interval", async (req, res) => {
  try {
    const armed = Boolean(req.body?.armed);
    const r = await query(
      "UPDATE workflows SET interval_armed = $1, updated_at = now() WHERE id = $2 RETURNING id, interval_armed",
      [armed, req.params.id]
    );
    if (!r.rows.length) return res.status(404).json({ error: "Workflow not found" });
    await notifyGameStateChanged(null, armed ? "interval_armed" : "interval_disarmed");
    res.json({ workflow: r.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id/runs", async (req, res) => {
  const result = await query(
    `SELECT wr.*, wv.version
     FROM workflow_runs wr
     JOIN workflow_versions wv ON wv.id = wr.workflow_version_id
     WHERE wr.workflow_id = $1
     ORDER BY wr.created_at DESC
     LIMIT 30`,
    [req.params.id]
  );
  res.json(result.rows);
});

export default router;
