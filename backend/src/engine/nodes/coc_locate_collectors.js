import { query } from "../../db/index.js";

export default {
  name: "coc_locate_collectors",
  displayName: "Locate Elixir Miners",
  description: "Scans the village and outputs coordinates, IDs, and fill levels of all Elixir Collectors.",
  category: "Clash of Clans",
  sideEffectClass: "READ_ONLY",
  credentials: [],
  hasTarget: true,
  hasSource: true,
  outputs: ["out"],
  actions: [
    {
      name: "scan",
      displayName: "Scan Village Collectors",
      fields: [
        {
          name: "resourceType",
          type: "select",
          options: ["elixir"],
          default: "elixir",
        },
      ],
    },
  ],

  async execute() {
    const res = await query(
      "SELECT collectors, elixir, elixir_storage_cap FROM player_state WHERE id = 'default_player'"
    );
    const row = res.rows[0];
    if (!row) throw new Error("Player state not initialized");

    const rawCollectors = Array.isArray(row.collectors) ? row.collectors : [];
    const collectors = rawCollectors.map((c) => {
      const current = Number(c.current_elixir || 0);
      const maxCap = Math.max(1, Number(c.max_capacity || 1500));
      const fillPct = Math.round((current / maxCap) * 100);
      return {
        id: c.id,
        buildingId: c.buildingId || c.id,
        name: c.name || `Elixir Collector Lv.${c.level || 1}`,
        x: c.x,
        y: c.y,
        level: c.level || 1,
        current_elixir: current,
        max_capacity: maxCap,
        fill_pct: fillPct,
        is_full: Boolean(c.is_full) || fillPct >= 90,
      };
    });

    return {
      scannedAt: new Date().toISOString(),
      collectorCount: collectors.length,
      storageElixir: row.elixir,
      storageCap: row.elixir_storage_cap,
      collectors,
    };
  },
};
