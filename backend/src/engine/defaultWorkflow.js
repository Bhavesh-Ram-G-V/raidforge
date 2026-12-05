import crypto from "crypto";
import { query, withTransaction } from "../db/index.js";

export const DEFAULT_WORKFLOW_ID = "11111111-1111-4111-8111-111111111111";
export const DEFAULT_TENANT_ID = "00000000-0000-0000-0000-000000000001";

export const DEFAULT_COC_GRAPH = {
  schemaVersion: 1,
  settings: { maxIterations: 10, timeoutSeconds: 600 },
  nodes: [
    {
      id: "node_trigger",
      type: "coc_trigger",
      position: { x: 80, y: 180 },
      data: {
        nodeName: "coc_trigger",
        displayName: "Trigger (Manual / Interval)",
        hasTarget: false,
        hasSource: true,
        outputs: ["out"],
        params: {
          mode: "manual",
          intervalSeconds: "10",
        },
      },
    },
    {
      id: "node_locate",
      type: "coc_locate_collectors",
      position: { x: 360, y: 180 },
      data: {
        nodeName: "coc_locate_collectors",
        displayName: "Locate Elixir Miners",
        hasTarget: true,
        hasSource: true,
        outputs: ["out"],
        params: {
          resourceType: "elixir",
        },
      },
    },
    {
      id: "node_check",
      type: "coc_check_collector_full",
      position: { x: 650, y: 180 },
      data: {
        nodeName: "coc_check_collector_full",
        displayName: "Check if Elixir Miners Full",
        hasTarget: true,
        hasSource: true,
        outputs: ["true", "false"],
        params: {
          thresholdPct: "90",
        },
      },
    },
    {
      id: "node_harvest",
      type: "coc_harvest_elixir",
      position: { x: 980, y: 70 },
      data: {
        nodeName: "coc_harvest_elixir",
        displayName: "Collect Elixir to Storage",
        hasTarget: true,
        hasSource: true,
        outputs: ["out"],
        params: {
          gemCost: "0",
          zeroGemSpendLock: "true",
        },
      },
    },
    {
      id: "node_delay",
      type: "coc_delay",
      position: { x: 980, y: 310 },
      data: {
        nodeName: "coc_delay",
        displayName: "Wait 5s (Durable Timer)",
        hasTarget: true,
        hasSource: true,
        outputs: ["out"],
        params: {
          milliseconds: "5000",
        },
      },
    },
    {
      id: "node_repeat",
      type: "coc_repeat",
      position: { x: 1280, y: 310 },
      data: {
        nodeName: "coc_repeat",
        displayName: "Repeat Loop",
        hasTarget: true,
        hasSource: true,
        outputs: ["loop", "done"],
        params: {
          maxIterations: "10",
          targetNodeId: "node_locate",
        },
      },
    },
  ],
  edges: [
    { id: "e_trigger_locate", source: "node_trigger", sourceHandle: "out", target: "node_locate", animated: true },
    { id: "e_locate_check", source: "node_locate", sourceHandle: "out", target: "node_check", animated: true },
    { id: "e_check_true", source: "node_check", sourceHandle: "true", target: "node_harvest", label: "true (>=90%)", animated: true, style: { stroke: "#22c55e", strokeWidth: 2 } },
    { id: "e_check_false", source: "node_check", sourceHandle: "false", target: "node_delay", label: "false (<90%)", animated: true, style: { stroke: "#f59e0b", strokeWidth: 2 } },
    { id: "e_delay_repeat", source: "node_delay", sourceHandle: "out", target: "node_repeat", animated: true },
    { id: "e_repeat_locate", source: "node_repeat", sourceHandle: "loop", target: "node_locate", label: "loop back", animated: true, style: { stroke: "#38bdf8", strokeDasharray: "5 5" } },
  ],
};

export function hashGraph(graph) {
  return crypto.createHash("sha256").update(JSON.stringify(graph)).digest("hex").slice(0, 16);
}

export async function createWorkflowVersion(workflowId, graph, client = null) {
  const exec = client ? client.query.bind(client) : query;
  const verRes = await exec(
    "SELECT COALESCE(MAX(version), 0) + 1 AS next_ver FROM workflow_versions WHERE workflow_id = $1",
    [workflowId]
  );
  const nextVer = verRes.rows[0].next_ver;
  const graphHash = hashGraph(graph);
  const inserted = await exec(
    `INSERT INTO workflow_versions (workflow_id, version, graph_json, graph_hash)
     VALUES ($1, $2, $3::jsonb, $4)
     RETURNING *`,
    [workflowId, nextVer, JSON.stringify(graph), graphHash]
  );
  await exec(
    "UPDATE workflows SET active_version_id = $1, graph = $2::jsonb, updated_at = now() WHERE id = $3",
    [inserted.rows[0].id, JSON.stringify(graph), workflowId]
  );
  return inserted.rows[0];
}

export async function seedDefaultWorkflow() {
  return withTransaction(async (client) => {
    const existing = await client.query(
      "SELECT id, active_version_id FROM workflows WHERE id = $1",
      [DEFAULT_WORKFLOW_ID]
    );

    if (!existing.rows.length) {
      await client.query(
        `INSERT INTO workflows (id, name, graph, tenant_id, is_default)
         VALUES ($1, $2, $3::jsonb, $4, true)
         ON CONFLICT (id) DO NOTHING`,
        [
          DEFAULT_WORKFLOW_ID,
          "Auto Elixir Collector Harvester",
          JSON.stringify(DEFAULT_COC_GRAPH),
          DEFAULT_TENANT_ID,
        ]
      );
      await createWorkflowVersion(DEFAULT_WORKFLOW_ID, DEFAULT_COC_GRAPH, client);
      console.log("✅ Seeded default workflow: Auto Elixir Collector Harvester");
    } else if (!existing.rows[0].active_version_id) {
      await createWorkflowVersion(DEFAULT_WORKFLOW_ID, DEFAULT_COC_GRAPH, client);
    }

    const res = await client.query("SELECT * FROM workflows WHERE id = $1", [DEFAULT_WORKFLOW_ID]);
    return res.rows[0];
  });
}

export async function resetDefaultWorkflow() {
  return withTransaction(async (client) => {
    await client.query(
      `INSERT INTO workflows (id, name, graph, tenant_id, is_default)
       VALUES ($1, $2, $3::jsonb, $4, true)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, graph = EXCLUDED.graph, is_default = true, updated_at = now()`,
      [
        DEFAULT_WORKFLOW_ID,
        "Auto Elixir Collector Harvester",
        JSON.stringify(DEFAULT_COC_GRAPH),
        DEFAULT_TENANT_ID,
      ]
    );
    await createWorkflowVersion(DEFAULT_WORKFLOW_ID, DEFAULT_COC_GRAPH, client);
    const res = await client.query("SELECT * FROM workflows WHERE id = $1", [DEFAULT_WORKFLOW_ID]);
    return res.rows[0];
  });
}
