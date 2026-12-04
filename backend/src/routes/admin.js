import { Router } from "express";
import crypto from "crypto";
import { query } from "../db/index.js";
import { requireAuth, requireAdmin, requireTenantActive, requireFullAuth } from "../middleware/auth.js";
import { sendInviteEmail, logAudit } from "./platform-auth.js";

const router = Router();

router.use(requireAuth, requireFullAuth, requireAdmin, requireTenantActive);

// ─── Admin Stats ──────────────────────────────────────────────────────────────

router.get("/stats", async (req, res) => {
  const tenantId = req.user.tenantId;
  try {
    const [userCount, workflowCount, executionCount, pendingInvites, recentExecutions] = await Promise.all([
      query(
        "SELECT COUNT(*) FROM users WHERE tenant_id = $1 AND is_active = true",
        [tenantId]
      ),
      query("SELECT COUNT(*) FROM workflows WHERE tenant_id = $1", [tenantId]),
      query(
        `SELECT COUNT(*) FROM executions e
         JOIN workflows w ON w.id = e.workflow_id
         WHERE w.tenant_id = $1 AND e.created_at > now() - INTERVAL '7 days'`,
        [tenantId]
      ),
      query(
        "SELECT COUNT(*) FROM invite_tokens WHERE tenant_id = $1 AND used_at IS NULL AND expires_at > now()",
        [tenantId]
      ),
      // Last 5 executions as an activity feed
      query(
        `SELECT e.id, e.status, e.created_at, w.name AS workflow_name, e.error
         FROM executions e
         JOIN workflows w ON w.id = e.workflow_id
         WHERE w.tenant_id = $1
         ORDER BY e.created_at DESC LIMIT 5`,
        [tenantId]
      ),
    ]);

    res.json({
      totalUsers:     parseInt(userCount.rows[0].count),
      totalWorkflows: parseInt(workflowCount.rows[0].count),
      executionsWeek: parseInt(executionCount.rows[0].count),
      pendingInvites: parseInt(pendingInvites.rows[0].count),
      recentActivity: recentExecutions.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── List users + pending invites ─────────────────────────────────────────────

router.get("/users", async (req, res) => {
  const tenantId = req.user.tenantId;
  try {
    const [usersRes, invitesRes] = await Promise.all([
      query(
        `SELECT id, email, full_name, 'user' AS role, is_active, last_login_at, created_at, must_change_password
         FROM users
         WHERE tenant_id = $1
         ORDER BY created_at DESC`,
        [tenantId]
      ),
      query(
        `SELECT id, email, created_at, expires_at, used_at
         FROM invite_tokens
         WHERE tenant_id = $1 AND role = 'user' AND used_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC`,
        [tenantId]
      ),
    ]);

    res.json({
      users:   usersRes.rows,
      pending: invitesRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Audit log for this tenant ────────────────────────────────────────────────

router.get("/logs", async (req, res) => {
  const tenantId = req.user.tenantId;
  const limit  = Math.min(parseInt(req.query.limit || "25"), 100);
  const offset = parseInt(req.query.page || "0") * limit;

  try {
    const result = await query(
      `SELECT al.id, al.user_email, al.action, al.metadata, al.ip_address, al.created_at
       FROM audit_logs al
       WHERE al.metadata->>'tenantId' = $1 OR al.user_id IN (SELECT id FROM users WHERE tenant_id = $1 UNION SELECT id FROM admins WHERE tenant_id = $1)
       ORDER BY al.created_at DESC
       LIMIT $2 OFFSET $3`,
      [tenantId, limit, offset]
    );
    const countRes = await query(
      `SELECT COUNT(*) FROM audit_logs al
       WHERE al.metadata->>'tenantId' = $1 OR al.user_id IN (SELECT id FROM users WHERE tenant_id = $1 UNION SELECT id FROM admins WHERE tenant_id = $1)`,
      [tenantId]
    );
    res.json({ logs: result.rows, total: parseInt(countRes.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Invite a new user ────────────────────────────────────────────────────────

router.post("/users/invite", async (req, res) => {
  const { email } = req.body;
  const tenantId  = req.user.tenantId;
  if (!email?.trim()) return res.status(400).json({ error: "email is required" });

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) return res.status(400).json({ error: "Invalid email address" });

  try {
    const tenantRes = await query("SELECT company_name, is_active FROM tenants WHERE id = $1", [tenantId]);
    const tenant = tenantRes.rows[0];
    if (!tenant?.is_active) {
      return res.status(403).json({ error: "Your tenant is not active. Cannot invite users." });
    }

    // Check for existing active invite
    const existing = await query(
      "SELECT id FROM invite_tokens WHERE email = $1 AND tenant_id = $2 AND used_at IS NULL AND expires_at > now()",
      [email.toLowerCase(), tenantId]
    );
    if (existing.rows.length) {
      return res.status(409).json({ error: "An active invite already exists for this email." });
    }

    const token = crypto.randomBytes(32).toString("hex");
    await query(
      "INSERT INTO invite_tokens (token, email, role, tenant_id, invited_by) VALUES ($1, $2, 'user', $3, $4)",
      [token, email.toLowerCase(), tenantId, req.user.sub]
    );

    const emailResult = await sendInviteEmail(email, "user", tenant.company_name, token);
    await logAudit(req.user.sub, req.user.email, "invite_sent", { toEmail: email, role: "user", tenantId }, req);

    res.status(201).json({
      message:   `Invite sent to ${email}`,
      emailSent: emailResult.emailSent,
      inviteUrl: emailResult.inviteUrl,
      reason:    emailResult.reason,
    });
  } catch (err) {
    console.error("User invite error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Resend invite for a pending invite token ─────────────────────────────────

router.post("/invites/:tokenId/resend", async (req, res) => {
  const tenantId = req.user.tenantId;
  try {
    const invRes = await query(
      "SELECT it.*, t.company_name FROM invite_tokens it JOIN tenants t ON t.id = it.tenant_id WHERE it.id = $1 AND it.tenant_id = $2 AND it.used_at IS NULL",
      [req.params.tokenId, tenantId]
    );
    if (!invRes.rows.length) return res.status(404).json({ error: "Invite not found or already used" });
    const inv = invRes.rows[0];

    const emailResult = await sendInviteEmail(inv.email, inv.role, inv.company_name, inv.token);
    await logAudit(req.user.sub, req.user.email, "invite_sent", { toEmail: inv.email, role: inv.role, tenantId, resend: true }, req);

    res.json({ message: `Invite resent to ${inv.email}`, emailSent: emailResult.emailSent, inviteUrl: emailResult.inviteUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Revoke a pending invite ──────────────────────────────────────────────────

router.delete("/invites/:tokenId", async (req, res) => {
  const tenantId = req.user.tenantId;
  try {
    await query(
      "UPDATE invite_tokens SET used_at = now() WHERE id = $1 AND tenant_id = $2 AND used_at IS NULL",
      [req.params.tokenId, tenantId]
    );
    await logAudit(req.user.sub, req.user.email, "invite_revoked", { inviteId: req.params.tokenId, tenantId }, req);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Toggle user active status ────────────────────────────────────────────────

router.patch("/users/:id", async (req, res) => {
  const { active } = req.body;
  const tenantId   = req.user.tenantId;
  if (typeof active !== "boolean") return res.status(400).json({ error: "'active' boolean required" });

  try {
    const result = await query(
      "UPDATE users SET is_active = $1, updated_at = now() WHERE id = $2 AND tenant_id = $3 RETURNING id, email, is_active",
      [active, req.params.id, tenantId]
    );
    if (!result.rows.length) return res.status(404).json({ error: "User not found in your tenant" });
    const action = active ? "user_activated" : "user_deactivated";
    await logAudit(req.user.sub, req.user.email, action, { userId: req.params.id, tenantId }, req);
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Delete a user from this tenant ──────────────────────────────────────────

router.delete("/users/:id", async (req, res) => {
  const tenantId = req.user.tenantId;
  if (req.params.id === req.user.sub) {
    return res.status(400).json({ error: "You cannot remove your own account." });
  }
  try {
    const result = await query(
      "DELETE FROM users WHERE id = $1 AND tenant_id = $2 RETURNING email",
      [req.params.id, tenantId]
    );
    if (!result.rows.length) return res.status(404).json({ error: "User not found in your tenant" });
    await logAudit(req.user.sub, req.user.email, "user_deleted", { userId: req.params.id, email: result.rows[0].email, tenantId }, req);
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
