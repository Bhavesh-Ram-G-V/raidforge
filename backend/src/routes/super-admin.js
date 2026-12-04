import { Router } from "express";
import crypto from "crypto";
import { query } from "../db/index.js";
import { requireAuth, requireSuperAdmin, signToken } from "../middleware/auth.js";
import { sendInviteEmail, logAudit } from "./platform-auth.js";

const router = Router();

// All super-admin routes require auth + super_admin role
router.use(requireAuth, requireSuperAdmin);

// ─── Stats ────────────────────────────────────────────────────────────────────

router.get("/stats", async (req, res) => {
  try {
    const [tenantCount, activeAdmins, totalUsers, recentLogins, suspended] = await Promise.all([
      query("SELECT COUNT(*) FROM tenants WHERE id != '00000000-0000-0000-0000-000000000001'"),
      query("SELECT COUNT(*) FROM admins WHERE is_active = true"),
      query("SELECT COUNT(*) FROM users WHERE is_active = true"),
      query("SELECT COUNT(*) FROM audit_logs WHERE action = 'login' AND created_at > now() - INTERVAL '24 hours'"),
      query("SELECT COUNT(*) FROM tenants WHERE is_active = false AND id != '00000000-0000-0000-0000-000000000001'"),
    ]);

    res.json({
      totalTenants:    parseInt(tenantCount.rows[0].count),
      activeAdmins:    parseInt(activeAdmins.rows[0].count),
      totalUsers:      parseInt(totalUsers.rows[0].count),
      loginsLast24h:   parseInt(recentLogins.rows[0].count),
      suspendedTenants: parseInt(suspended.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Stats Timeline: signups per week (last 12 weeks) ─────────────────────────

router.get("/stats/timeline", async (req, res) => {
  try {
    const result = await query(`
      SELECT
        to_char(date_trunc('week', created_at), 'Mon DD') AS week,
        COUNT(*) AS signups
      FROM tenants
      WHERE id != '00000000-0000-0000-0000-000000000001'
        AND created_at > now() - INTERVAL '12 weeks'
      GROUP BY date_trunc('week', created_at)
      ORDER BY date_trunc('week', created_at)
    `);
    res.json(result.rows.map(r => ({ week: r.week, signups: parseInt(r.signups) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Tenants: list with search / filter / pagination ─────────────────────────

router.get("/tenants", async (req, res) => {
  const { search = "", status = "all", plan = "all", page = "0", limit = "25" } = req.query;
  const offset = parseInt(page) * parseInt(limit);
  const conditions = ["t.id != '00000000-0000-0000-0000-000000000001'"];
  const params = [];

  if (search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(`(t.company_name ILIKE $${params.length} OR a.email ILIKE $${params.length})`);
  }
  if (status === "active")   conditions.push("t.is_active = true");
  if (status === "inactive") conditions.push("t.is_active = false");
  if (plan !== "all")        { params.push(plan); conditions.push(`t.plan = $${params.length}`); }

  const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";

  try {
    params.push(parseInt(limit), offset);
    const result = await query(
      `SELECT
         t.id, t.company_name, t.plan, t.is_active, t.created_at, t.updated_at,
         a.email AS admin_email, a.full_name AS admin_name, a.last_login_at AS admin_last_login,
         (SELECT COUNT(*) FROM users WHERE tenant_id = t.id) AS user_count
       FROM tenants t
       LEFT JOIN admins a ON a.tenant_id = t.id
       ${where}
       ORDER BY t.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const countParams = params.slice(0, params.length - 2);
    const countResult = await query(
      `SELECT COUNT(DISTINCT t.id) FROM tenants t
       LEFT JOIN admins a ON a.tenant_id = t.id
       ${where}`,
      countParams
    );

    res.json({ tenants: result.rows, total: parseInt(countResult.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Tenant Detail: company + invite history ──────────────────────────────────

router.get("/tenants/:id", async (req, res) => {
  try {
    const [tenantRes, adminsRes, usersRes, invitesRes] = await Promise.all([
      query(
        `SELECT t.*, a.email AS admin_email, a.full_name AS admin_name, a.last_login_at AS admin_last_login
         FROM tenants t
         LEFT JOIN admins a ON a.tenant_id = t.id
         WHERE t.id = $1`,
        [req.params.id]
      ),
      query(
        "SELECT id, email, full_name, 'admin' AS role, is_active, last_login_at, created_at FROM admins WHERE tenant_id = $1",
        [req.params.id]
      ),
      query(
        "SELECT id, email, full_name, 'user' AS role, is_active, last_login_at, created_at FROM users WHERE tenant_id = $1 ORDER BY created_at DESC",
        [req.params.id]
      ),
      query(
        "SELECT id, email, role, expires_at, used_at, created_at FROM invite_tokens WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 20",
        [req.params.id]
      ),
    ]);
    if (!tenantRes.rows.length) return res.status(404).json({ error: "Tenant not found" });
    const allUsers = [...adminsRes.rows, ...usersRes.rows];
    res.json({ tenant: tenantRes.rows[0], users: allUsers, invites: invitesRes.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Create Tenant + invite admin ────────────────────────────────────────────

router.post("/tenants", async (req, res) => {
  const { companyName, adminEmail, plan } = req.body;
  if (!companyName?.trim() || !adminEmail?.trim()) {
    return res.status(400).json({ error: "companyName and adminEmail are required" });
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(adminEmail)) return res.status(400).json({ error: "Invalid email address" });

  try {
    const tenantRes = await query(
      "INSERT INTO tenants (company_name, plan, is_active, created_by) VALUES ($1, $2, false, $3) RETURNING *",
      [companyName.trim(), plan || "standard", req.user.sub]
    );
    const tenant = tenantRes.rows[0];
    const token = crypto.randomBytes(32).toString("hex");
    await query(
      "INSERT INTO invite_tokens (token, email, role, tenant_id, invited_by) VALUES ($1, $2, 'admin', $3, $4)",
      [token, adminEmail.toLowerCase(), tenant.id, req.user.sub]
    );
    const emailResult = await sendInviteEmail(adminEmail, "admin", companyName.trim(), token);
    await logAudit(req.user.sub, req.user.email, "invite_sent", { toEmail: adminEmail, role: "admin", tenantId: tenant.id }, req);

    res.status(201).json({
      tenant,
      emailSent: emailResult.emailSent,
      inviteUrl: emailResult.inviteUrl,
      reason: emailResult.reason,
      message: emailResult.emailSent
        ? `Invite sent to ${adminEmail}`
        : `Company created! (Invite email could not be sent: ${emailResult.reason || "SMTP error"})`,
    });
  } catch (err) {
    console.error("Create tenant error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Activate / Deactivate Tenant ─────────────────────────────────────────────

router.patch("/tenants/:id/activate", async (req, res) => {
  const { active } = req.body;
  if (typeof active !== "boolean") return res.status(400).json({ error: "'active' boolean required" });
  try {
    const result = await query(
      "UPDATE tenants SET is_active = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [active, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Tenant not found" });
    const action = active ? "tenant_activated" : "tenant_deactivated";
    await logAudit(req.user.sub, req.user.email, action, { tenantId: req.params.id }, req);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Delete Tenant ────────────────────────────────────────────────────────────

router.delete("/tenants/:id", async (req, res) => {
  if (req.params.id === "00000000-0000-0000-0000-000000000001") {
    return res.status(400).json({ error: "Cannot delete the super admin tenant" });
  }
  try {
    await query("DELETE FROM tenants WHERE id = $1", [req.params.id]);
    await logAudit(req.user.sub, req.user.email, "tenant_deleted", { tenantId: req.params.id }, req);
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Revoke Pending Invite ────────────────────────────────────────────────────

router.delete("/tenants/:id/invites/:tokenId", async (req, res) => {
  try {
    await query(
      "UPDATE invite_tokens SET used_at = now() WHERE id = $1 AND tenant_id = $2 AND used_at IS NULL",
      [req.params.tokenId, req.params.id]
    );
    await logAudit(req.user.sub, req.user.email, "invite_revoked", { inviteId: req.params.tokenId, tenantId: req.params.id }, req);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Impersonate Admin ────────────────────────────────────────────────────────

router.post("/tenants/:id/impersonate", async (req, res) => {
  try {
    const adminRes = await query(
      "SELECT * FROM admins WHERE tenant_id = $1 AND is_active = true LIMIT 1",
      [req.params.id]
    );
    if (!adminRes.rows.length) {
      return res.status(404).json({ error: "No active admin found for this tenant" });
    }
    const admin = adminRes.rows[0];
    const tenantRes = await query("SELECT company_name FROM tenants WHERE id = $1", [req.params.id]);

    const impersonationToken = signToken({
      sub:          admin.id,
      email:        admin.email,
      role:         "admin",
      tenantId:     admin.tenant_id,
      name:         admin.full_name,
      impersonating: true,
      impersonatedBy: req.user.sub,
      impersonatedByEmail: req.user.email,
    }, "30m");

    await logAudit(req.user.sub, req.user.email, "impersonation_started", {
      targetUserId: admin.id,
      targetEmail:  admin.email,
      tenantId:     req.params.id,
      companyName:  tenantRes.rows[0]?.company_name,
    }, req);

    res.json({
      token: impersonationToken,
      adminEmail: admin.email,
      companyName: tenantRes.rows[0]?.company_name,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Admins list ──────────────────────────────────────────────────────────────

router.get("/admins", async (req, res) => {
  try {
    const result = await query(
      `SELECT a.id, a.email, a.full_name, a.is_active, a.last_login_at, a.created_at,
              t.company_name, t.plan, t.is_active AS tenant_active
       FROM admins a
       JOIN tenants t ON t.id = a.tenant_id
       ORDER BY a.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Audit Logs with full filtering ──────────────────────────────────────────

router.get("/logs", async (req, res) => {
  const limit  = Math.min(parseInt(req.query.limit || "25"), 200);
  const offset = parseInt(req.query.page || "0") * limit;
  const { action, actor, from, to } = req.query;

  try {
    const conditions = [];
    const params = [];

    if (action) { params.push(action); conditions.push(`al.action = $${params.length}`); }
    if (actor)  { params.push(`%${actor}%`); conditions.push(`al.user_email ILIKE $${params.length}`); }
    if (from)   { params.push(from); conditions.push(`al.created_at >= $${params.length}`); }
    if (to)     { params.push(to);   conditions.push(`al.created_at <= $${params.length}`); }

    const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";

    params.push(limit, offset);
    const result = await query(
      `SELECT al.id, al.user_email, al.action, al.metadata, al.ip_address, al.created_at
       FROM audit_logs al
       ${where}
       ORDER BY al.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    const countParams = params.slice(0, params.length - 2);
    const countResult = await query(
      `SELECT COUNT(*) FROM audit_logs al ${where}`,
      countParams
    );

    res.json({ logs: result.rows, total: parseInt(countResult.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Settings KV Store ────────────────────────────────────────────────────────

router.get("/settings", async (req, res) => {
  try {
    const result = await query("SELECT key, value FROM platform_settings");
    const settings = {};
    for (const r of result.rows) settings[r.key] = r.value;
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch("/settings", async (req, res) => {
  const { key, value } = req.body;
  if (!key) return res.status(400).json({ error: "'key' is required" });
  try {
    await query(
      `INSERT INTO platform_settings (key, value, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
      [key, JSON.stringify(value)]
    );
    await logAudit(req.user.sub, req.user.email, "settings_updated", { key, value }, req);
    res.json({ success: true, key, value });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
