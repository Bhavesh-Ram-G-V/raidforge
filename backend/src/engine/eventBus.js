import { EventEmitter } from "events";
import pg from "pg";
import { query } from "../db/index.js";

const localBus = new EventEmitter();
localBus.setMaxListeners(100);

let listenClient = null;

/**
 * Append a durable event to run_events and broadcast via PostgreSQL NOTIFY
 * so separate API and Worker processes stay synchronized in real time.
 */
export async function appendRunEvent(runId, eventType, payload = {}, client = null) {
  const exec = client ? client.query.bind(client) : query;
  const seqRes = await exec(
    "SELECT COALESCE(MAX(sequence), 0) + 1 AS next_seq FROM run_events WHERE run_id = $1",
    [runId]
  );
  const sequence = seqRes.rows[0].next_seq;
  const inserted = await exec(
    `INSERT INTO run_events (run_id, sequence, event_type, payload_json)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING *`,
    [runId, sequence, eventType, JSON.stringify(payload)]
  );
  const eventRow = inserted.rows[0];

  const msg = JSON.stringify({
    runId,
    id: eventRow.id,
    sequence: eventRow.sequence,
    event_type: eventRow.event_type,
    payload_json: eventRow.payload_json,
    created_at: eventRow.created_at,
  });

  // Notify across processes (PostgreSQL payload limit is 8000 bytes)
  const truncatedMsg = msg.length > 7500
    ? JSON.stringify({ runId, sequence: eventRow.sequence, event_type: eventRow.event_type, truncated: true })
    : msg;

  await exec("SELECT pg_notify('run_events_channel', $1)", [truncatedMsg]);
  localBus.emit(`run:${runId}`, eventRow);
  localBus.emit("run:any", eventRow);
  return eventRow;
}

export async function notifyGameStateChanged(playerState, reason = "update", client = null) {
  const exec = client ? client.query.bind(client) : query;
  const msg = JSON.stringify({
    reason,
    updated_at: playerState?.updated_at || new Date().toISOString(),
  });
  await exec("SELECT pg_notify('game_state_channel', $1)", [msg]);
  localBus.emit("game:state", { reason, state: playerState });
}

export async function startEventListener() {
  if (listenClient) return;
  listenClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
  listenClient.on("error", (err) => {
    console.error("[EventBus] PG listener error:", err.message);
    listenClient = null;
    setTimeout(() => startEventListener().catch(() => {}), 2000);
  });
  await listenClient.connect();
  await listenClient.query("LISTEN run_events_channel");
  await listenClient.query("LISTEN game_state_channel");

  listenClient.on("notification", async (msg) => {
    try {
      const data = JSON.parse(msg.payload || "{}");
      if (msg.channel === "run_events_channel" && data.runId) {
        if (data.truncated) {
          const r = await query(
            "SELECT * FROM run_events WHERE run_id = $1 AND sequence = $2",
            [data.runId, data.sequence]
          );
          if (r.rows[0]) {
            localBus.emit(`run:${data.runId}`, r.rows[0]);
            localBus.emit("run:any", r.rows[0]);
          }
        } else {
          localBus.emit(`run:${data.runId}`, data);
          localBus.emit("run:any", data);
        }
      } else if (msg.channel === "game_state_channel") {
        const stateRes = await query("SELECT * FROM player_state WHERE id = 'default_player'");
        if (stateRes.rows[0]) {
          localBus.emit("game:state", { reason: data.reason, state: stateRes.rows[0] });
        }
      }
    } catch (err) {
      console.error("[EventBus] Failed to parse notification:", err.message);
    }
  });
  console.log("📡 PostgreSQL LISTEN/NOTIFY bridge active");
}

export function subscribeRunEvents(runId, handler) {
  const key = `run:${runId}`;
  localBus.on(key, handler);
  return () => localBus.off(key, handler);
}

export function subscribeGameState(handler) {
  localBus.on("game:state", handler);
  return () => localBus.off("game:state", handler);
}
