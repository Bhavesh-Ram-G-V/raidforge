import "dotenv/config";
import dns from "dns";
dns.setDefaultResultOrder("ipv4first");
import path from "path";
import fs from "fs";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "url";
import { query } from "./db/index.js";
import { loadRegistry } from "./engine/nodes/registry.js";
import { startEmailPolling } from "./engine/emailPoller.js";
import { startSchedulePolling } from "./engine/schedulePoller.js";
import { recoverFromCrash, getQueueStats } from "./queue/index.js";
import workflowsRouter from "./routes/workflows.js";
import webhooksRouter from "./routes/webhooks.js";
import credentialsRouter from "./routes/credentials.js";
import nodesRouter from "./routes/nodes.js";
import authRouter from "./routes/auth.js";
import platformAuthRouter from "./routes/platform-auth.js";
import superAdminRouter from "./routes/super-admin.js";
import adminRouter from "./routes/admin.js";
import userRouter from "./routes/user.js";
import siteRouter from "./routes/site.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

const allowedOrigins = [
  process.env.FRONTEND_URL || "http://localhost:3000",
];
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error("CORS: origin not allowed"));
  },
  credentials: true,
}));
app.use(express.json());

// ─── Routes ───────────────────────────────────────────────────────────────────

// Public & Site Management APIs (sitemap.xml, robots.txt, themes, site settings)
app.use("/", siteRouter);

// Platform auth (login / invite / me) — public + JWT-guarded internally
app.use("/api/platform-auth", platformAuthRouter);

// Management APIs — guarded by role middleware inside each router
app.use("/api/super-admin", superAdminRouter);
app.use("/api/admin", adminRouter);
app.use("/api/user", userRouter);

// Existing routes (kept as-is; tenant scoping handled inside each router)
app.use("/api/workflows", workflowsRouter);
app.use("/api/credentials", credentialsRouter);
app.use("/api/nodes", nodesRouter);
app.use("/api/auth", authRouter);          // existing OAuth for workflow nodes (Google, LinkedIn, FB)
app.use("/webhook", webhooksRouter);

app.get("/api/health", async (req, res) => {
  try {
    await query("SELECT 1");
    res.json({ status: "ok", db: "connected", queue: getQueueStats() });
  } catch {
    res.status(503).json({ status: "error", db: "disconnected" });
  }
});

// ─── Super Admin Seeder ───────────────────────────────────────────────────────
// Runs once on boot: if SUPER_ADMIN_SEED_EMAIL is set and no super admin exists yet,
// create a placeholder record so the first Google login can link to it.
async function seedSuperAdmin() {
  const seedEmail    = process.env.SUPER_ADMIN_SEED_EMAIL || "mohamed.aamir.khan.123@gmail.com";
  const seedPassword = process.env.SUPER_ADMIN_SEED_PASSWORD; // undefined = force reset on first login
  const SUPER_ADMIN_TENANT = "00000000-0000-0000-0000-000000000001";

  let passwordHash = null;
  let mustChange   = true;   // default: force password reset on first login

  if (seedPassword && seedPassword.length >= 12) {
    // A real password was supplied — use it as-is (no forced reset)
    passwordHash = await bcrypt.hash(seedPassword, 12);
    mustChange   = false;
  } else if (seedPassword) {
    // Short/temp password supplied — set it but still force reset on first login
    passwordHash = await bcrypt.hash(seedPassword, 12);
    mustChange   = true;
  }
  // If no password at all, account is Google-OAuth-only (passwordHash stays null)

  await query(
    `INSERT INTO super_admins (email, password_hash, is_active, full_name, must_change_password)
     VALUES ($1, $2, true, 'Super Admin', $3)
     ON CONFLICT (email) DO UPDATE
       SET is_active = true`,
    [seedEmail.toLowerCase(), passwordHash, mustChange]
  );
  console.log(`✅ Super Admin ready: ${seedEmail}${mustChange ? " (password reset required on first login)" : ""}`);
}


const PORT = process.env.PORT || 3001;

async function start() {
  await loadRegistry();
  console.log("Node registry loaded");

  const schema = fs.readFileSync(path.join(__dirname, "db", "schema.sql"), "utf8");
  await query(schema);
  console.log("Schema migrated");

  // Run incremental migrations
  const migrationsDir = path.join(__dirname, "db", "migrations");
  if (fs.existsSync(migrationsDir)) {
    const migFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith(".sql")).sort();
    for (const file of migFiles) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
      await query(sql);
      console.log(`Migration applied: ${file}`);
    }
  }

  await seedSuperAdmin();


  const recovery = await recoverFromCrash();
  if (recovery.crashed || recovery.requeued) {
    console.log(
      `Crash recovery: ${recovery.crashed} execution(s) marked as crashed, ${recovery.requeued} re-queued`
    );
  }

  startEmailPolling().catch((err) => console.error("Email poller failed:", err));
  startSchedulePolling().catch((err) => console.error("Schedule poller failed:", err));

  app.listen(PORT, () => {
    console.log(`FlowForge running on http://localhost:${PORT}`);
  });
}

start();
