import IntegrationNode from "./IntegrationNode";

const API = process.env.REACT_APP_API_URL || "/api";

export const nodeTypes = {
  __integration: IntegrationNode,
};

let cachedSchemas = null;

export async function fetchNodeSchemas() {
  if (cachedSchemas) return cachedSchemas;
  try {
    const res = await fetch(`${API}/nodes`);
    const list = await res.json();
    const schemas = {};
    for (const node of list) {
      const detail = await fetch(`${API}/nodes/${node.name}`).then((r) => r.json());
      schemas[node.name] = detail;
    }
    cachedSchemas = schemas;
    return schemas;
  } catch (err) {
    console.error("Failed to fetch node schemas", err);
    return {};
  }
}

export function getNodeSchema(name) {
  return cachedSchemas?.[name] || null;
}

export function getPaletteItems() {
  if (!cachedSchemas) return [];
  return Object.values(cachedSchemas).map((s) => ({
    type: s.name,
    label: s.displayName,
    category: s.category || "Other",
  }));
}

export function createNodeData(schema) {
  const defaults = {};
  for (const action of schema.actions || []) {
    for (const field of action.fields || []) {
      defaults[field.name] = field.default ?? "";
    }
  }
  return {
    nodeName: schema.name,
    displayName: schema.displayName,
    category: schema.category || "Integrations",
    sideEffectClass: schema.sideEffectClass || "READ_ONLY",
    outputs: schema.outputs || (schema.hasSource === false ? [] : ["out"]),
    type: "__integration",
    hasTarget: schema.hasTarget,
    hasSource: schema.hasSource,
    params: defaults,
    actions: schema.actions,
    credentials: schema.credentials,
  };
}
