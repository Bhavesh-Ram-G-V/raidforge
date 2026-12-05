import { query } from "../../db/index.js";

export default {
  name: "coc_check_collector_full",
  displayName: "Check if Elixir Miners Full",
  description: "Checks persisted miner coordinates against live fill percentage and branches true or false.",
  category: "Clash of Clans",
  sideEffectClass: "READ_ONLY",
  credentials: [],
  hasTarget: true,
  hasSource: true,
  outputs: ["true", "false"],
  actions: [
    {
      name: "check",
      displayName: "Inspect Fill Threshold",
      fields: [
        {
          name: "thresholdPct",
          type: "string",
          default: "90",
          placeholder: "90",
        },
      ],
    },
  ],

  async execute(context, params) {
    const thresholdPct = Math.min(100, Math.max(1, Number(params.thresholdPct || 90)));

    // Use persisted coordinates from Step 1 (coc_locate_collectors), reconciled with live player_state fill levels
    const locateOutput = Object.values(context.outputs || {}).find(
      (o) => o && Array.isArray(o.collectors)
    );
    const res = await query("SELECT collectors FROM player_state WHERE id = 'default_player'");
    const liveCollectors = Array.isArray(res.rows[0]?.collectors) ? res.rows[0].collectors : [];

    const locatedIds = new Set((locateOutput?.collectors || []).map((c) => c.id));
    const targetCollectors = locatedIds.size
      ? liveCollectors.filter((c) => locatedIds.has(c.id))
      : liveCollectors;

    const evaluated = targetCollectors.map((c) => {
      const current = Number(c.current_elixir || 0);
      const maxCap = Math.max(1, Number(c.max_capacity || 1500));
      const fillPct = Math.round((current / maxCap) * 100);
      const ready = fillPct >= thresholdPct || Boolean(c.is_full) || current >= maxCap;
      return {
        id: c.id,
        x: c.x,
        y: c.y,
        level: c.level,
        current_elixir: current,
        max_capacity: maxCap,
        fill_pct: fillPct,
        ready,
      };
    });

    const fullCollectors = evaluated.filter((c) => c.ready);
    const maxFillPct = evaluated.reduce((m, c) => Math.max(m, c.fill_pct), 0);
    const isFull = fullCollectors.length > 0;

    return {
      checkedAt: new Date().toISOString(),
      thresholdPct,
      isFull,
      branchHandle: isFull ? "true" : "false",
      maxFillPct,
      fullCollectorCount: fullCollectors.length,
      fullCollectors,
      usedPersistedCoordinates: Boolean(locateOutput?.collectors?.length),
    };
  },
};
