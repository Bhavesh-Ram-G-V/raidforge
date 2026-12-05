import "dotenv/config";
import dns from "dns";
dns.setDefaultResultOrder("ipv4first");
import path from "path";
import fs from "fs";
import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { query } from "./db/index.js";
import { runMigrations } from "./db/migrate.js";
import { loadRegistry } from "./engine/nodes/registry.js";
import { seedDefaultWorkflow } from "./engine/defaultWorkflow.js";
import { startEventListener } from "./engine/eventBus.js";
import workflowsRouter from "./routes/workflows.js";
import runsRouter from "./routes/runs.js";
import gameRouter from "./routes/game.js";
import playerRouter from "./routes/player.js";
import chaosRouter from "./routes/chaos.js";
import nodesRouter from "./routes/nodes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
];

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(null, true); // Local-first dev convenience
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/api/game", gameRouter);
app.use("/api/player", playerRouter);
app.use("/api/chaos", chaosRouter);
app.use("/api/workflows", workflowsRouter);
app.use("/api/runs", runsRouter);
app.use("/api/nodes", nodesRouter);

app.get("/api/health", async (req, res) => {
  try {
    await query("SELECT 1");
    const wRes = await query(
      `SELECT COUNT(*)::int AS alive_workers
       FROM worker_status
       WHERE status = 'alive' AND last_heartbeat_at > now() - interval '6 seconds'`
    );
    res.json({
      status: "ok",
      service: "api",
      db: "connected",
      aliveWorkers: wRes.rows[0]?.alive_workers || 0,
    });
  } catch (err) {
    res.status(503).json({ status: "error", db: "disconnected", error: err.message });
  }
});

// ─── Serve Built Clash of Clans Game Testbed at /game ─────────────────────────
const gameDistDir = path.resolve(__dirname, "../../game-testbed/dist");
if (fs.existsSync(gameDistDir)) {
  app.use("/assets", express.static(path.join(gameDistDir, "assets")));
  app.use("/game", express.static(gameDistDir));
  app.get("/game/*", (req, res) => {
    res.sendFile(path.join(gameDistDir, "index.html"));
  });
  console.log("🎮 Serving game-testbed at /game and /assets");
}

const PORT = process.env.PORT || 3001;

async function startApi() {
  await loadRegistry();
  console.log("🧩 Node registry loaded");

  await runMigrations();
  console.log("🗄️  Database schema & migrations ready");

  await seedDefaultWorkflow();
  await startEventListener();

  app.listen(PORT, () => {
    console.log(`🏰 Clash Automation Studio API running on http://localhost:${PORT}`);
  });
}

startApi().catch((err) => {
  console.error("Failed to start API server:", err);
  process.exit(1);
});
