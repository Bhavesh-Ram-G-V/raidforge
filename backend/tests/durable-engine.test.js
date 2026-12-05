import test from "node:test";
import assert from "node:assert/strict";
import { loadRegistry, getNode, getNodeSchema } from "../src/engine/nodes/registry.js";
import { DEFAULT_COC_GRAPH, hashGraph } from "../src/engine/defaultWorkflow.js";

test("Node registry loads all CoC automation nodes with typed ports", async () => {
  await loadRegistry();

  const required = [
    "coc_trigger",
    "coc_locate_collectors",
    "coc_check_collector_full",
    "coc_harvest_elixir",
    "coc_delay",
    "coc_repeat",
  ];

  for (const name of required) {
    const node = getNode(name);
    assert.ok(node, `Missing node plugin: ${name}`);
    const schema = getNodeSchema(name);
    assert.equal(schema.category, "Clash of Clans");
  }

  const checkSchema = getNodeSchema("coc_check_collector_full");
  assert.deepEqual(checkSchema.outputs, ["true", "false"]);

  const repeatSchema = getNodeSchema("coc_repeat");
  assert.deepEqual(repeatSchema.outputs, ["loop", "done"]);
});

test("Default CoC workflow graph contains expected nodes, branches, and hash", () => {
  assert.equal(DEFAULT_COC_GRAPH.nodes.length, 6);
  assert.equal(DEFAULT_COC_GRAPH.edges.length, 6);

  const trueEdge = DEFAULT_COC_GRAPH.edges.find(
    (e) => e.source === "node_check" && e.sourceHandle === "true"
  );
  const falseEdge = DEFAULT_COC_GRAPH.edges.find(
    (e) => e.source === "node_check" && e.sourceHandle === "false"
  );
  assert.equal(trueEdge.target, "node_harvest");
  assert.equal(falseEdge.target, "node_delay");

  const hash = hashGraph(DEFAULT_COC_GRAPH);
  assert.equal(hash.length, 16);
});

test("Zero-Gem-Spend Lock rejects any harvest action with gemCost > 0", async () => {
  await loadRegistry();
  const harvest = getNode("coc_harvest_elixir");

  await assert.rejects(
    async () => {
      await harvest.execute(
        { runId: "test-run", stepId: "test-step", nodeId: "node_harvest", iterationIndex: 0 },
        { gemCost: "25" }
      );
    },
    (err) => {
      assert.equal(err.code, "SAFETY_POLICY_VIOLATION");
      assert.equal(err.nonRetryable, true);
      assert.match(err.message, /Zero-Gem-Spend Lock/);
      return true;
    }
  );
});

test("coc_delay schedules durable WAIT_TIMER without blocking", async () => {
  await loadRegistry();
  const delayNode = getNode("coc_delay");
  const start = Date.now();
  const out = await delayNode.execute({}, { milliseconds: "5000" });
  const elapsed = Date.now() - start;

  assert.equal(out.__control, "WAIT_TIMER");
  assert.equal(out.delayMs, 5000);
  assert.ok(elapsed < 200, "Delay node must not block worker thread");
  assert.ok(Date.parse(out.resumeAt) > Date.now());
});

test("coc_repeat enforces server-side max iteration cap", async () => {
  await loadRegistry();
  const repeatNode = getNode("coc_repeat");

  const cont = await repeatNode.execute(
    { iterationIndex: 2, maxIterations: 10 },
    { maxIterations: "999", targetNodeId: "node_locate" }
  );
  assert.equal(cont.__control, "REPEAT");
  assert.equal(cont.maxIterations, 10);
  assert.equal(cont.nextIteration, 3);

  const done = await repeatNode.execute(
    { iterationIndex: 49, maxIterations: 50 },
    { maxIterations: "500", targetNodeId: "node_locate" }
  );
  assert.equal(done.__control, "DONE");
  assert.equal(done.maxIterations, 50);
});
