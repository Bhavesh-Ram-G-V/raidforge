import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const registry = new Map();

export async function loadRegistry() {
  const entries = fs.readdirSync(__dirname, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith(".js") && entry.name !== "registry.js") {
      const mod = await import(`./${entry.name}`);
      const node = mod.default || mod;
      if (node?.name) {
        registry.set(node.name, node);
      }
    }
  }
  return registry;
}

export function getNode(name) {
  return registry.get(name);
}

export function getAllNodes() {
  return Array.from(registry.values());
}

export function getNodeSchema(name) {
  const node = registry.get(name);
  if (!node) return null;
  return {
    name: node.name,
    displayName: node.displayName,
    description: node.description,
    category: node.category || "Integrations",
    sideEffectClass: node.sideEffectClass || "READ_ONLY",
    hasTarget: node.hasTarget !== false,
    hasSource: node.hasSource !== false,
    outputs: node.outputs || (node.hasSource === false ? [] : ["out"]),
    credentials: (node.credentials || []).map((c) => ({
      name: c.name,
      type: c.type,
      fields: c.fields || [],
    })),
    actions: (node.actions || []).map((a) => ({
      name: a.name,
      displayName: a.displayName,
      fields: a.fields || [],
    })),
  };
}
