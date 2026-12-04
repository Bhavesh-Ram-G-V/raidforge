import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db/index.js";
import { requireAuth, requireFullAuth, requireTenantActive } from "../middleware/auth.js";
import { logAudit } from "./platform-auth.js";

const router = Router();

// All user routes — any authenticated, non-reset-scoped, active-tenant user
router.use(requireAuth, requireFullAuth, requireTenantActive);

function getTableName(role) {
  if (role === "super_admin") return "super_admins";
  if (role === "admin") return "admins";
  return "users";
}

// ─── GET /profile ─────────────────────────────────────────────────────────────
// Returns rich profile including company name + execution stats

router.get("/profile", async (req, res) => {
  const role = req.user.role || "user";
  const tableName = getTableName(role);

  try {
    const [userRes, tenantRes, execStats, recentExecs] = await Promise.all([
      query(
        `SELECT id, email, full_name, '${role}' AS role, is_active, last_login_at, created_at, must_change_password FROM ${tableName} WHERE id = $1`,
        [req.user.sub]
      ),
      query(
        "SELECT company_name, plan, is_active FROM tenants WHERE id = $1",
        [req.user.tenantId]
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE e.status = 'success')  AS successes,
           COUNT(*) FILTER (WHERE e.status = 'failed')   AS failures,
           COUNT(*)                                       AS total
         FROM executions e
         JOIN workflows w ON w.id = e.workflow_id
         WHERE w.tenant_id = $1
           AND e.created_at > now() - INTERVAL '30 days'`,
        [req.user.tenantId]
      ),
      query(
        `SELECT e.id, e.status, e.created_at, e.error, w.name AS workflow_name
         FROM executions e
         JOIN workflows w ON w.id = e.workflow_id
         WHERE w.tenant_id = $1
         ORDER BY e.created_at DESC LIMIT 8`,
        [req.user.tenantId]
      ),
    ]);

    if (!userRes.rows.length) return res.status(404).json({ error: "User not found" });

    res.json({
      user:        userRes.rows[0],
      tenant:      tenantRes.rows[0] || {},
      execStats:   execStats.rows[0] || { successes: 0, failures: 0, total: 0 },
      recentExecs: recentExecs.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PATCH /profile — update display name ─────────────────────────────────────

router.patch("/profile", async (req, res) => {
  const { fullName } = req.body;
  if (!fullName?.trim()) return res.status(400).json({ error: "fullName is required" });

  const tableName = getTableName(req.user.role);

  try {
    const result = await query(
      `UPDATE ${tableName} SET full_name = $1, updated_at = now() WHERE id = $2 RETURNING id, email, full_name`,
      [fullName.trim(), req.user.sub]
    );
    await logAudit(req.user.sub, req.user.email, "profile_updated", { fullName: fullName.trim() }, req);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /change-password ────────────────────────────────────────────────────

router.post("/change-password", async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "currentPassword and newPassword are required" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: "New password must be at least 8 characters" });
  }

  const tableName = getTableName(req.user.role);

  try {
    const userRes = await query(
      `SELECT id, password_hash FROM ${tableName} WHERE id = $1`,
      [req.user.sub]
    );
    if (!userRes.rows.length) return res.status(404).json({ error: "User not found" });

    const user = userRes.rows[0];
    if (!user.password_hash) {
      return res.status(400).json({ error: "This account uses Google sign-in. Password change is not available." });
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) return res.status(401).json({ error: "Current password is incorrect." });

    const hash = await bcrypt.hash(newPassword, 12);
    await query(
      `UPDATE ${tableName} SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2`,
      [hash, req.user.sub]
    );
    await logAudit(req.user.sub, req.user.email, "password_changed", {}, req);
    res.json({ success: true, message: "Password updated successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /notifications ───────────────────────────────────────────────────────

router.get("/notifications", async (req, res) => {
  res.json({ notifications: [], total: 0 });
});

export default router;
