import "dotenv/config";
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import { query } from "./db/index.js";
import { runMigrations } from "./db/migrate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER_PATH = path.resolve(__dirname, "worker.js");

let child = null;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function startChild() {
  if (child) return;
  console.log("🚀 [Supervisor] Spawning durable worker process...");
  child = spawn(process.execPath, [WORKER_PATH], {
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code, signal) => {
    console.log(`🛑 [Supervisor] Worker exited (code=${code}, signal=${signal})`);
    child = null;
  });
}

async function main() {
  await runMigrations();
  // On fresh container boot, reset desired_state to 'running' so reboot recovery runs automatically
  await query(
    `INSERT INTO worker_control (id, desired_state, updated_at)
     VALUES ('default', 'running', now())
     ON CONFLICT (id) DO UPDATE SET desired_state = 'running', updated_at = now()`
  );

  startChild();

  process.on("SIGTERM", () => {
    child?.kill("SIGTERM");
    process.exit(0);
  });
  process.on("SIGINT", () => {
    child?.kill("SIGINT");
    process.exit(0);
  });

  while (true) {
    try {
      const res = await query("SELECT desired_state FROM worker_control WHERE id = 'default'");
      const desired = res.rows[0]?.desired_state || "running";

      if (desired === "running" && !child) {
        startChild();
      } else if (desired === "killed" && child) {
        // Worker itself will exit via kill_requested; if still lingering, ensure it stops
        child.kill("SIGKILL");
      }
    } catch {
      // ignore transient DB errors
    }
    await sleep(700);
  }
}

main().catch((err) => {
  console.error("Supervisor fatal error:", err);
  process.exit(1);
});
