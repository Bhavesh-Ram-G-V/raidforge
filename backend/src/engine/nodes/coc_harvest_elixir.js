import { withTransaction } from "../../db/index.js";
import { appendRunEvent, notifyGameStateChanged } from "../eventBus.js";

export default {
  name: "coc_harvest_elixir",
  displayName: "Collect Elixir to Storage",
  description: "Harvests full Elixir Collectors into Elixir Storage with idempotent action intents and Zero-Gem-Spend Lock.",
  category: "Clash of Clans",
  sideEffectClass: "IDEMPOTENT_WRITE",
  credentials: [],
  hasTarget: true,
  hasSource: true,
  outputs: ["out"],
  actions: [
    {
      name: "harvest",
      displayName: "Harvest Full Collectors",
      fields: [
        {
          name: "gemCost",
          type: "string",
          default: "0",
          placeholder: "0 (Zero-Gem-Spend Lock)",
        },
        {
          name: "zeroGemSpendLock",
          type: "select",
          options: ["true", "false"],
          default: "true",
        },
      ],
    },
  ],

  async execute(context, params) {
    // Hard Zero-Gem-Spend Lock Safety Policy
    const gemCost = Number(params.gemCost || 0);
    if (gemCost > 0) {
      throw Object.assign(
        new Error(`Zero-Gem-Spend Lock triggered: rejected action requesting ${gemCost} gems.`),
        { code: "SAFETY_POLICY_VIOLATION", nonRetryable: true }
      );
    }

    const { runId, stepId, nodeId, iterationIndex = 0 } = context;
    const idempotencyKey = `${runId}:${iterationIndex}:${nodeId}`;

    // Identify full collectors from upstream check or live state
    const checkOutput = Object.values(context.outputs || {}).find(
      (o) => o && Array.isArray(o.fullCollectors)
    );
    const targetIds = (checkOutput?.fullCollectors || []).map((c) => c.id);

    return withTransaction(async (client) => {
      // Check if an action_intent with this idempotency_key was already resolved
      const existingIntent = await client.query(
        "SELECT * FROM action_intents WHERE idempotency_key = $1",
        [idempotencyKey]
      );
      if (
        existingIntent.rows.length &&
        ["EXECUTED", "RECONCILED"].includes(existingIntent.rows[0].status)
      ) {
        return {
          ...(existingIntent.rows[0].result_json || {}),
          idempotentReplay: true,
        };
      }

      // Lock player_state row for atomic harvest
      const playerRes = await client.query(
        "SELECT * FROM player_state WHERE id = 'default_player' FOR UPDATE"
      );
      const player = playerRes.rows[0];
      if (!player) throw new Error("Player state not found");

      const collectors = Array.isArray(player.collectors) ? player.collectors : [];
      const toHarvest = collectors.filter((c) =>
        targetIds.length ? targetIds.includes(c.id) : Number(c.current_elixir || 0) > 0
      );

      // Create durable INTENT_CREATED record BEFORE mutating village resources
      let intentId = existingIntent.rows[0]?.id;
      if (!intentId) {
        const intentRes = await client.query(
          `INSERT INTO action_intents (run_id, step_id, idempotency_key, action_type, status, request_json)
           VALUES ($1, $2, $3, 'coc_harvest_elixir', 'INTENT_CREATED', $4::jsonb)
           RETURNING id`,
          [
            runId,
            stepId,
            idempotencyKey,
            JSON.stringify({ targetCollectorIds: toHarvest.map((c) => c.id), gemCost: 0 }),
          ]
        );
        intentId = intentRes.rows[0].id;
        await appendRunEvent(
          runId,
          "action.intent_created",
          { intentId, idempotencyKey, actionType: "coc_harvest_elixir", targetCollectorIds: toHarvest.map((c) => c.id) },
          client
        );
      }

      // Compute storage room & transfer elixir from collectors -> storage
      let storageRoom = Math.max(0, Number(player.elixir_storage_cap) - Number(player.elixir));
      let totalHarvested = 0;
      const harvestedDetails = [];

      const updatedCollectors = collectors.map((c) => {
        const isTarget = toHarvest.some((t) => t.id === c.id);
        if (!isTarget || storageRoom <= 0) return c;
        const available = Math.floor(Number(c.current_elixir || 0));
        const taken = Math.min(available, storageRoom);
        if (taken <= 0) return c;
        storageRoom -= taken;
        totalHarvested += taken;
        const remaining = available - taken;
        harvestedDetails.push({
          id: c.id,
          x: c.x,
          y: c.y,
          harvested: taken,
          remaining,
        });
        return {
          ...c,
          current_elixir: remaining,
          is_full: remaining >= Math.floor(Number(c.max_capacity || 1500) * 0.9),
        };
      });

      const newElixir = Number(player.elixir) + totalHarvested;
      const storageFull = totalHarvested === 0 && toHarvest.some((c) => Number(c.current_elixir || 0) > 0) && storageRoom <= 0;

      const updatedPlayerRes = await client.query(
        `UPDATE player_state
         SET elixir = $1, collectors = $2::jsonb, updated_at = now()
         WHERE id = 'default_player'
         RETURNING *`,
        [newElixir, JSON.stringify(updatedCollectors)]
      );

      const resultPayload = {
        harvestedAt: new Date().toISOString(),
        idempotencyKey,
        totalHarvested,
        previousElixir: Number(player.elixir),
        newElixir,
        elixirStorageCap: Number(player.elixir_storage_cap),
        storageFull,
        message: storageFull
          ? "Elixir Storage is full — no room left to transfer from collectors."
          : `Collected +${totalHarvested} Elixir into Storage.`,
        harvestedCollectors: harvestedDetails,
        gemsSpent: 0,
        zeroGemSpendVerified: true,
      };

      await client.query(
        `UPDATE action_intents
         SET status = 'EXECUTED', result_json = $1::jsonb, resolved_at = now()
         WHERE id = $2`,
        [JSON.stringify(resultPayload), intentId]
      );

      await appendRunEvent(
        runId,
        "action.executed",
        { intentId, idempotencyKey, totalHarvested, newElixir, harvestedDetails },
        client
      );

      await notifyGameStateChanged(updatedPlayerRes.rows[0], "elixir_harvested", client);

      return resultPayload;
    });
  },
};
