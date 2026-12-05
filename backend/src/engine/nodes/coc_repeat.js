export default {
  name: "coc_repeat",
  displayName: "Repeat N (Bounded Loop)",
  description: "Loops back to a target node up to maxIterations (enforced by server hard cap).",
  category: "Clash of Clans",
  sideEffectClass: "READ_ONLY",
  credentials: [],
  hasTarget: true,
  hasSource: true,
  outputs: ["loop", "done"],
  actions: [
    {
      name: "repeat",
      displayName: "Bounded Repeat",
      fields: [
        {
          name: "maxIterations",
          type: "string",
          default: "10",
          placeholder: "10",
        },
        {
          name: "targetNodeId",
          type: "string",
          default: "node_locate",
          placeholder: "node_locate",
        },
      ],
    },
  ],

  async execute(context, params) {
    const HARD_CAP = 50;
    const requestedMax = Math.max(1, Number(params.maxIterations || 10));
    const effectiveMax = Math.min(requestedMax, context.maxIterations || HARD_CAP, HARD_CAP);
    const currentIter = Number(context.iterationIndex || 0);
    const shouldLoop = currentIter + 1 < effectiveMax;

    return {
      __control: shouldLoop ? "REPEAT" : "DONE",
      currentIteration: currentIter,
      nextIteration: currentIter + 1,
      maxIterations: effectiveMax,
      targetNodeId: params.targetNodeId || "node_locate",
    };
  },
};
