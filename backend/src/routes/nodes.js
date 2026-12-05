import { Router } from "express";
import { getAllNodes, getNodeSchema } from "../engine/nodes/registry.js";

const router = Router();

router.get("/", async (req, res) => {
  const nodes = getAllNodes().map((n) => ({
    name: n.name,
    displayName: n.displayName,
    description: n.description,
    category: n.category || "Integrations",
    sideEffectClass: n.sideEffectClass || "READ_ONLY",
    outputs: n.outputs || (n.hasSource === false ? [] : ["out"]),
    credentials: (n.credentials || []).map((c) => c.name),
  }));
  res.json(nodes);
});

router.get("/:name", async (req, res) => {
  const schema = getNodeSchema(req.params.name);
  if (!schema) return res.status(404).json({ error: "Node not found" });
  res.json(schema);
});

export default router;
