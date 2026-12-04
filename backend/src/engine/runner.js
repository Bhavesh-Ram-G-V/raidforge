import { getNode } from "./nodes/registry.js";
import { getCredentialsForNode } from "./credentials.js";

function formatDate(date, fmt) {
  const pad = (n) => String(n).padStart(2, "0");
  const map = { "YYYY": date.getFullYear(), "MM": pad(date.getMonth() + 1), "DD": pad(date.getDate()) };
  return fmt ? fmt.replace(/YYYY|MM|DD/g, (k) => map[k]) : date.toISOString().split("T")[0];
}

function resolveExpressions(template, context) {
  if (typeof template === "string") {
    return template.replace(/\{\{([^}]+)\}\}/g, (_, expr) => {
      const trimmed = expr.trim();

      if (trimmed === "$today") return formatDate(new Date(), "YYYY-MM-DD");
      if (trimmed === "$yesterday") {
        const d = new Date(); d.setDate(d.getDate() - 1);
        return formatDate(d, "YYYY-MM-DD");
      }
      const dateMatch = trimmed.match(/^\$(today|yesterday)\('?(YYYY[^']*)'?\)$/);
      if (dateMatch) {
        const d = new Date();
        if (dateMatch[1] === "yesterday") d.setDate(d.getDate() - 1);
        return formatDate(d, dateMatch[2]);
      }

      const fallbackMatch = trimmed.match(/^(.+?)\s*\|\|\s*['"](.*)['"]$/);
      let pathStr = trimmed;
      let fallbackVal = undefined;

      if (fallbackMatch) {
        pathStr = fallbackMatch[1].trim();
        fallbackVal = fallbackMatch[2];
      }

      const value = pathStr.split(".").reduce((obj, key) => obj?.[key], context);
      if (value !== undefined && value !== null && value !== "") {
        if (typeof value === "object") return JSON.stringify(value);
        return String(value);
      }

      if (fallbackVal !== undefined) {
        return fallbackVal;
      }

      return "";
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

export async function executeWorkflow(graph, triggerPayload = {}, opts = {}) {
  const { nodes, edges } = graph;

  if (!nodes?.length) {
    return { success: false, error: "No nodes in workflow" };
  }

  const adj = new Map();
  const inDegree = new Map();

  for (const node of nodes) {
    adj.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const edge of edges) {
    if (adj.has(edge.source)) {
      adj.get(edge.source).push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    }
  }

  const queue = [];
  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder = [];
  while (queue.length) {
    const nodeId = queue.shift();
    topoOrder.push(nodeId);
    for (const neighbor of adj.get(nodeId) || []) {
      inDegree.set(neighbor, inDegree.get(neighbor) - 1);
      if (inDegree.get(neighbor) === 0) queue.push(neighbor);
    }
  }

  if (topoOrder.length !== nodes.length) {
    return { success: false, error: "Workflow contains a cycle" };
  }

  const outputs = new Map();
  const results = [];
  let aborted = false;

  for (let idx = 0; idx < topoOrder.length; idx++) {
    const nodeId = topoOrder[idx];
    const nodeDef = nodes.find((n) => n.id === nodeId);
    if (!nodeDef) continue;

    const nodeType = nodeDef.type || nodeDef.data?.type;
    const plugin = getNode(nodeType);
    if (!plugin) {
      results.push({ nodeId, nodeType, error: `Unknown node type: ${nodeType}` });
      continue;
    }

    const inputEdges = edges.filter((e) => e.target === nodeId);
    const inputs = {};
    for (const edge of inputEdges) {
      inputs[edge.sourceHandle || edge.source] = outputs.get(edge.source);
    }

    const context = {
      payload: triggerPayload,
      inputs,
      outputs: Object.fromEntries(outputs),
    };

    const params = nodeDef.data?.params || {};
    const resolvedParams = {};
    for (const [key, value] of Object.entries(params)) {
      resolvedParams[key] = resolveExpressions(value, context);
    }

    const resolvedData = {};
    for (const [key, value] of Object.entries(nodeDef.data || {})) {
      if (key === "params") continue;
      resolvedData[key] = resolveExpressions(value, context);
    }

    let credentials = null;
    if (plugin.credentials?.length) {
      const credDef = plugin.credentials[0];
      credentials = await getCredentialsForNode(nodeType, credDef.name);
    }

    const start = Date.now();
    try {
      const output = await plugin.execute(
        { ...context, ...resolvedData },
        resolvedParams,
        credentials
      );
      outputs.set(nodeId, output);
      const nodeResult = {
        nodeId,
        nodeType,
        input: context.inputs,
        output,
        duration: Date.now() - start,
      };
      results.push(nodeResult);

      if (opts.onNodeComplete) {
        opts.onNodeComplete(nodeResult);
      }

      const remainingNodes = new Set(topoOrder.slice(idx + 1));
      for (const [key] of outputs) {
        const stillNeeded = edges.some(
          (e) => e.source === key && remainingNodes.has(e.target)
        );
        if (!stillNeeded) {
          outputs.delete(key);
        }
      }
    } catch (err) {
      console.error(`[Runner] Error in node ${nodeId}:`, err);
      const error = err.message || String(err);
      const nodeResult = {
        nodeId,
        nodeType,
        input: context.inputs,
        error,
        duration: Date.now() - start,
      };
      results.push(nodeResult);

      if (opts.onNodeComplete) {
        opts.onNodeComplete(nodeResult);
      }

      return { success: false, error, failedNode: nodeId, results, aborted: true };
    }
  }

  return { success: true, results, aborted: false };
}

export { executeWorkflow as executeWorkflowGraph };
