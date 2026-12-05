import { Router } from "express";
import { query, withTransaction } from "../db/index.js";
import { notifyGameStateChanged, subscribeGameState } from "../engine/eventBus.js";

const router = Router();

async function getFullGameSnapshot() {
  const playerRes = await query("SELECT * FROM player_state WHERE id = 'default_player'");
  const workerRes = await query(
    `SELECT worker_id, pid, status, last_heartbeat_at,
            (last_heartbeat_at > now() - interval '6 seconds' AND status = 'alive') AS is_alive
     FROM worker_status
     ORDER BY last_heartbeat_at DESC
     LIMIT 3`
  );
  const activeRunRes = await query(
    `SELECT id, workflow_id, status, current_node_id, iteration_index, lease_owner, lease_version, resume_at, started_at, created_at
     FROM workflow_runs
     ORDER BY created_at DESC
     LIMIT 1`
  );

  let latestRun = activeRunRes.rows[0] || null;
  if (latestRun) {
    const stepRes = await query(
      `SELECT node_id, node_type, status, output_json, started_at, finished_at
       FROM node_executions
       WHERE run_id = $1
       ORDER BY started_at DESC
       LIMIT 1`,
      [latestRun.id]
    );
    const harvestRes = await query(
      `SELECT output_json
       FROM node_executions
       WHERE run_id = $1 AND node_type = 'coc_harvest_elixir' AND status = 'SUCCEEDED'
       ORDER BY finished_at DESC
       LIMIT 1`,
      [latestRun.id]
    );
    latestRun = {
      ...latestRun,
      currentStep: stepRes.rows[0] || null,
      lastHarvest: harvestRes.rows[0]?.output_json || null,
    };
  }

  const armedRes = await query(
    `SELECT id, name, graph, interval_armed
     FROM workflows
     WHERE interval_armed = true
     ORDER BY updated_at DESC
     LIMIT 1`
  );
  const armedWf = armedRes.rows[0] || null;
  const triggerNode = armedWf?.graph?.nodes?.find((n) => (n.data?.nodeName || n.type) === "coc_trigger");
  const autoMonitor = armedWf
    ? {
        armed: true,
        workflowId: armedWf.id,
        workflowName: armedWf.name,
        intervalSeconds: Number(triggerNode?.data?.params?.intervalSeconds || 5),
      }
    : { armed: false };

  const workers = workerRes.rows;
  const aliveWorker = workers.find((w) => w.is_alive) || null;

  return {
    player: playerRes.rows[0] || null,
    worker: {
      alive: Boolean(aliveWorker),
      activeWorker: aliveWorker,
      recentWorkers: workers,
    },
    latestRun,
    autoMonitor,
  };
}

router.get("/health", async (req, res) => {
  try {
    const snap = await getFullGameSnapshot();
    res.json({
      status: snap.player?.wifi_disconnected ? "disconnected" : "connected",
      wifiDisconnected: Boolean(snap.player?.wifi_disconnected),
      isOffline: Boolean(snap.player?.is_offline),
      workerAlive: snap.worker.alive,
      subscriptionTier: snap.player?.subscription_tier || "free",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/state", async (req, res) => {
  try {
    const snap = await getFullGameSnapshot();
    res.json(snap);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SSE live game stream (syncs village collectors, storage, offline status, worker health)
router.get("/events", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const sendSnapshot = async (reason = "snapshot") => {
    try {
      const snap = await getFullGameSnapshot();
      res.write(`event: game_state\n`);
      res.write(`data: ${JSON.stringify({ reason, ...snap })}\n\n`);
    } catch {
      // ignore closed stream
    }
  };

  await sendSnapshot("initial");

  const unsub = subscribeGameState(({ reason }) => {
    sendSnapshot(reason || "update");
  });

  // Periodic heartbeat snapshot so worker alive status updates promptly even after crash
  const pollTimer = setInterval(() => {
    sendSnapshot("heartbeat");
  }, 2000);

  req.on("close", () => {
    unsub();
    clearInterval(pollTimer);
  });
});

// Toggle Go Offline / Go Online mode
router.post("/offline", async (req, res) => {
  try {
    const { isOffline } = req.body || {};
    const cur = await query("SELECT is_offline FROM player_state WHERE id = 'default_player'");
    const nextOffline =
      typeof isOffline === "boolean" ? isOffline : !Boolean(cur.rows[0]?.is_offline);

    const updated = await query(
      "UPDATE player_state SET is_offline = $1, updated_at = now() WHERE id = 'default_player' RETURNING *",
      [nextOffline]
    );
    await notifyGameStateChanged(updated.rows[0], nextOffline ? "went_offline" : "went_online");
    res.json({ player: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manual player harvest inside village (blocked when offline or wifi disconnected)
router.post("/collect", async (req, res) => {
  try {
    const { collectorId } = req.body || {};
    const result = await withTransaction(async (client) => {
      const pRes = await client.query(
        "SELECT * FROM player_state WHERE id = 'default_player' FOR UPDATE"
      );
      const player = pRes.rows[0];
      if (!player) throw new Error("Player not found");

      if (player.is_offline) {
        return { blocked: true, status: 403, error: "Offline Mode Active — manual player input is locked." };
      }
      if (player.wifi_disconnected) {
        return { blocked: true, status: 503, error: "Wi-Fi Disconnected — cannot reach village server." };
      }

      const collectors = Array.isArray(player.collectors) ? player.collectors : [];
      let storageRoom = Math.max(0, Number(player.elixir_storage_cap) - Number(player.elixir));
      let harvested = 0;

      const updatedCollectors = collectors.map((c) => {
        if (collectorId && c.id !== collectorId) return c;
        const available = Math.floor(Number(c.current_elixir || 0));
        const taken = Math.min(available, storageRoom);
        storageRoom -= taken;
        harvested += taken;
        const remaining = available - taken;
        return {
          ...c,
          current_elixir: remaining,
          is_full: remaining >= Math.floor(Number(c.max_capacity || 1500) * 0.9),
        };
      });

      const up = await client.query(
        "UPDATE player_state SET elixir = $1, collectors = $2::jsonb, updated_at = now() WHERE id = 'default_player' RETURNING *",
        [Number(player.elixir) + harvested, JSON.stringify(updatedCollectors)]
      );
      await notifyGameStateChanged(up.rows[0], "manual_collect", client);
      return { blocked: false, harvested, player: up.rows[0] };
    });

    if (result.blocked) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sync village state from game-testbed or simulator controls
router.post("/sync", async (req, res) => {
  try {
    const { gold, elixir, elixir_storage_cap, gems, collectors, village_layout } = req.body || {};
    const curRes = await query("SELECT * FROM player_state WHERE id = 'default_player'");
    const cur = curRes.rows[0];
    if (!cur) return res.status(404).json({ error: "Player state not found" });

    if (cur.is_offline || cur.wifi_disconnected) {
      return res.json({ player: cur, skipped: true, reason: "offline_or_disconnected" });
    }

    const updated = await query(
      `UPDATE player_state
       SET gold = COALESCE($1, gold),
           elixir = COALESCE($2, elixir),
           elixir_storage_cap = COALESCE($3, elixir_storage_cap),
           gems = COALESCE($4, gems),
           collectors = COALESCE($5::jsonb, collectors),
           village_layout = COALESCE($6::jsonb, village_layout),
           updated_at = now()
       WHERE id = 'default_player'
       RETURNING *`,
      [
        typeof gold === "number" ? gold : null,
        typeof elixir === "number" ? elixir : null,
        typeof elixir_storage_cap === "number" && elixir_storage_cap > 0 ? elixir_storage_cap : null,
        typeof gems === "number" ? gems : null,
        collectors ? JSON.stringify(collectors) : null,
        village_layout ? JSON.stringify(village_layout) : null,
      ]
    );
    await notifyGameStateChanged(updated.rows[0], "sync");
    res.json({ player: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Preset collector fill levels / storage reset for fast demoing
router.post("/collectors/preset", async (req, res) => {
  try {
    const { preset = "full" } = req.body || {};
    const curRes = await query("SELECT * FROM player_state WHERE id = 'default_player'");
    const cur = curRes.rows[0];
    const collectors = Array.isArray(cur?.collectors) ? cur.collectors : [];

    if (preset === "reset_storage") {
      const updated = await query(
        `UPDATE player_state
         SET elixir = 1200, elixir_storage_cap = GREATEST(elixir_storage_cap, 7000), updated_at = now()
         WHERE id = 'default_player'
         RETURNING *`
      );
      await notifyGameStateChanged(updated.rows[0], "preset_reset_storage");
      return res.json({ player: updated.rows[0] });
    }

    const pct = preset === "full" || preset === "reset" ? 0.95 : preset === "half" ? 0.5 : 0;
    const updatedCollectors = collectors.map((c) => {
      const cap = Number(c.max_capacity || 2000);
      const val = Math.round(cap * pct);
      return { ...c, current_elixir: val, is_full: pct >= 0.9 };
    });

    const newElixir = preset === "reset" ? 1200 : cur.elixir;
    const updated = await query(
      `UPDATE player_state
       SET collectors = $1::jsonb, elixir = $2, updated_at = now()
       WHERE id = 'default_player'
       RETURNING *`,
      [JSON.stringify(updatedCollectors), newElixir]
    );
    await notifyGameStateChanged(updated.rows[0], `preset_${preset}`);
    res.json({ player: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
