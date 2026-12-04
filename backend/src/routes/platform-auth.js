import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import https from "https";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import nodemailer from "nodemailer";
import rateLimit from "express-rate-limit";
import { query } from "../db/index.js";
import { signToken, requireAuth } from "../middleware/auth.js";

const router = Router();

const SUPER_ADMIN_TENANT = "00000000-0000-0000-0000-000000000001";

// ─── Friendly error messages for OAuth/network failures ─────────────────────
function humanizeError(err) {
  const msg = (err?.message || "").toLowerCase();
  if (msg.includes("eai_again") || msg.includes("getaddrinfo") || msg.includes("dns")) {
    return "google_unavailable";
  }
  if (msg.includes("econnrefused") || msg.includes("econnreset") || msg.includes("network")) {
    return "network_error";
  }
  if (msg.includes("timeout") || msg.includes("tls")) {
    return "timeout";
  }
  if (msg.includes("invalid_grant") || msg.includes("invalid grant")) {
    return "oauth_expired";
  }
  if (msg.includes("invalid_client") || msg.includes("unauthorized_client")) {
    return "oauth_config";
  }
  return "auth_failed";
}

// ─── Rate limiter: 5 attempts per 15 minutes per IP ──────────────────────────
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again in 15 minutes." },
  skipSuccessfulRequests: true,
});

// ─── Google OAuth (Supports Super Admin, Admin, and User) ──────────────────────

const PLATFORM_GOOGLE_SCOPES = ["openid", "email", "profile"];

function getPlatformGoogleClient() {
  const clientId     = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri  = `${process.env.BACKEND_URL || "http://localhost:3001"}/api/platform-auth/google/callback`;
  const agent        = new https.Agent({ family: 4 });
  return new OAuth2Client({
    clientId,
    clientSecret,
    redirectUri,
    transporterOptions: { agent },
  });
}

// Initiate Google login with target role in state
router.get("/google", (req, res) => {
  const role = req.query.role || "super_admin";
  const client = getPlatformGoogleClient();
  const state = JSON.stringify({ role });
  const url = client.generateAuthUrl({
    access_type: "online",
    scope: PLATFORM_GOOGLE_SCOPES,
    prompt: "select_account",
    state,
  });
  res.redirect(url);
});

// Google OAuth callback
router.get("/google/callback", async (req, res) => {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const { code, error, state } = req.query;

  if (error) return res.redirect(`${frontendUrl}?platform_auth=error&reason=${encodeURIComponent(error)}`);
  if (!code) return res.redirect(`${frontendUrl}?platform_auth=error&reason=missing_code`);

  let targetRole = "super_admin";
  try {
    if (state) {
      const parsed = JSON.parse(state);
      if (parsed.role) targetRole = parsed.role;
    }
  } catch { /* ignore state parse failure */ }

  try {
    const client = getPlatformGoogleClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload   = ticket.getPayload();
    const googleId  = payload.sub;
    const email     = payload.email.toLowerCase();
    const name      = payload.name;
    const avatarUrl = payload.picture;

    let user = null;
    let tenantId = null;

    if (targetRole === "super_admin") {
      let userRow = await query(
        "SELECT * FROM super_admins WHERE google_id = $1 OR email = $2 LIMIT 1",
        [googleId, email]
      );
      if (userRow.rows.length === 0) {
        const seedEmail = process.env.SUPER_ADMIN_SEED_EMAIL || "mohamed.aamir.khan.123@gmail.com";
        if (email !== seedEmail.toLowerCase()) {
          return res.redirect(`${frontendUrl}/?platform_auth=error&reason=not_authorized`);
        }
        const inserted = await query(
          `INSERT INTO super_admins (email, google_id, full_name, avatar_url, is_active)
           VALUES ($1, $2, $3, $4, true)
           ON CONFLICT (email) DO UPDATE
             SET google_id = $2, full_name = $3, avatar_url = $4, updated_at = now()
           RETURNING *`,
          [email, googleId, name, avatarUrl]
        );
        userRow = { rows: [inserted.rows[0]] };
      }
      user = userRow.rows[0];
      user.role = "super_admin";
      tenantId = SUPER_ADMIN_TENANT;

      await query(
        "UPDATE super_admins SET google_id = $1, avatar_url = $2, full_name = COALESCE($3, full_name), last_login_at = now(), updated_at = now() WHERE id = $4",
        [googleId, avatarUrl, name, user.id]
      );
    } else if (targetRole === "admin") {
      const adminRes = await query(
        "SELECT * FROM admins WHERE google_id = $1 OR email = $2 LIMIT 1",
        [googleId, email]
      );
      if (!adminRes.rows.length) {
        return res.redirect(`${frontendUrl}/admin/login?platform_auth=error&reason=No admin account found for ${encodeURIComponent(email)}. Contact Super Admin.`);
      }
      user = adminRes.rows[0];
      user.role = "admin";
      tenantId = user.tenant_id;

      // Check tenant status
      const tenantRes = await query("SELECT is_active FROM tenants WHERE id = $1", [tenantId]);
      if (!tenantRes.rows[0]?.is_active) {
        return res.redirect(`${frontendUrl}/admin/login?platform_auth=error&reason=Your company account is suspended.`);
      }

      await query(
        "UPDATE admins SET google_id = $1, avatar_url = $2, full_name = COALESCE($3, full_name), last_login_at = now(), updated_at = now() WHERE id = $4",
        [googleId, avatarUrl, name, user.id]
      );
    } else {
      // Regular user
      const userRes = await query(
        "SELECT * FROM users WHERE google_id = $1 OR email = $2 LIMIT 1",
        [googleId, email]
      );
      if (!userRes.rows.length) {
        return res.redirect(`${frontendUrl}/user/login?platform_auth=error&reason=No user account found for ${encodeURIComponent(email)}. Ask your admin for an invite.`);
      }
      user = userRes.rows[0];
      user.role = "user";
      tenantId = user.tenant_id;

      // Check tenant status
      const tenantRes = await query("SELECT is_active FROM tenants WHERE id = $1", [tenantId]);
      if (!tenantRes.rows[0]?.is_active) {
        return res.redirect(`${frontendUrl}/user/login?platform_auth=error&reason=Your company account is suspended.`);
      }

      await query(
        "UPDATE users SET google_id = $1, avatar_url = $2, full_name = COALESCE($3, full_name), last_login_at = now(), updated_at = now() WHERE id = $4",
        [googleId, avatarUrl, name, user.id]
      );
    }

    if (!user.is_active) {
      const redirectPath = targetRole === "super_admin" ? "/super-admin" : targetRole === "admin" ? "/admin/login" : "/user/login";
      return res.redirect(`${frontendUrl}${redirectPath}?platform_auth=error&reason=account_inactive`);
    }

    await logAudit(user.id, user.email, "login", { method: "google", role: user.role }, req);

    const jwt = signToken({ sub: user.id, email: user.email, role: user.role, tenantId, name: user.full_name });

    let redirectPath = "/super-admin";
    if (user.role === "admin") redirectPath = "/admin/login";
    if (user.role === "user") redirectPath = "/user/login";

    return res.redirect(`${frontendUrl}${redirectPath}?platform_auth=success&token=${jwt}&role=${user.role}&name=${encodeURIComponent(name || "")}`);
  } catch (err) {
    console.error("Platform Google auth error:", err.message);
    const friendlyReason = humanizeError(err);
    const redirectLogin = targetRole === "super_admin" ? "/" : targetRole === "admin" ? "/admin/login" : "/user/login";
    return res.redirect(`${frontendUrl}${redirectLogin}?platform_auth=error&reason=${friendlyReason}`);
  }
});

// ─── Password Login ───────────────────────────────────────────────────────────

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password) return res.status(400).json({ error: "email and password required" });

  const cleanEmail = email.toLowerCase().trim();

  try {
    let user = null;
    let userRole = role;

    if (role === "super_admin") {
      const r = await query("SELECT * FROM super_admins WHERE email = $1 LIMIT 1", [cleanEmail]);
      user = r.rows[0];
      userRole = "super_admin";
    } else if (role === "admin") {
      const r = await query("SELECT * FROM admins WHERE email = $1 LIMIT 1", [cleanEmail]);
      user = r.rows[0];
      userRole = "admin";
    } else if (role === "user") {
      const r = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [cleanEmail]);
      user = r.rows[0];
      userRole = "user";
    } else {
      // No role specified — search super_admins, admins, users in order
      const sa = await query("SELECT * FROM super_admins WHERE email = $1 LIMIT 1", [cleanEmail]);
      if (sa.rows.length) { user = sa.rows[0]; userRole = "super_admin"; }
      else {
        const ad = await query("SELECT * FROM admins WHERE email = $1 LIMIT 1", [cleanEmail]);
        if (ad.rows.length) { user = ad.rows[0]; userRole = "admin"; }
        else {
          const us = await query("SELECT * FROM users WHERE email = $1 LIMIT 1", [cleanEmail]);
          if (us.rows.length) { user = us.rows[0]; userRole = "user"; }
        }
      }
    }

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Check account lockout
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const remainingMs = new Date(user.locked_until) - new Date();
      const remainingMin = Math.ceil(remainingMs / 60000);
      return res.status(429).json({
        error: `Account temporarily locked due to too many failed attempts. Try again in ${remainingMin} minute(s).`
      });
    }

    if (!user.is_active) return res.status(403).json({ error: "Account is inactive. Contact your administrator." });
    if (!user.password_hash) return res.status(401).json({ error: "This account uses Google login" });

    const valid = await bcrypt.compare(password, user.password_hash);

    const tableName = userRole === "super_admin" ? "super_admins" : userRole === "admin" ? "admins" : "users";

    if (!valid) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
      await query(
        `UPDATE ${tableName} SET failed_login_attempts = $1, locked_until = $2, updated_at = now() WHERE id = $3`,
        [attempts, lockUntil, user.id]
      );
      await logAudit(user.id, user.email, "login_failed", { attempts, role: userRole }, req);
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Successful login — reset lockout counters
    await query(
      `UPDATE ${tableName} SET failed_login_attempts = 0, locked_until = NULL, last_login_at = now(), updated_at = now() WHERE id = $1`,
      [user.id]
    );

    const tenantId = userRole === "super_admin" ? SUPER_ADMIN_TENANT : user.tenant_id;

    // For admins & users, check tenant is active
    if (userRole !== "super_admin" && tenantId) {
      const tenantRes = await query("SELECT is_active FROM tenants WHERE id = $1", [tenantId]);
      if (!tenantRes.rows[0]?.is_active) {
        return res.status(403).json({ error: "Your company account is not yet active. Please contact support." });
      }
    }

    // If must_change_password, return a limited token flagged for reset only
    if (user.must_change_password) {
      const resetToken = signToken(
        { sub: user.id, email: user.email, role: userRole, tenantId, scope: "password_reset" },
        "30m"
      );
      return res.json({ requiresPasswordReset: true, resetToken });
    }

    await logAudit(user.id, user.email, "login", { method: "password", role: userRole }, req);

    const token = signToken({
      sub: user.id,
      email: user.email,
      role: userRole,
      tenantId,
      name: user.full_name,
    });

    res.json({ token, role: userRole, name: user.full_name, email: user.email });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ error: "Login failed" });
  }
});

// ─── Force password change (requires scope=password_reset token) ──────────────

router.post("/change-password", requireAuth, async (req, res) => {
  if (req.user.scope !== "password_reset") {
    return res.status(403).json({ error: "This endpoint is for forced password resets only" });
  }
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }

  const role = req.user.role;
  const tableName = role === "super_admin" ? "super_admins" : role === "admin" ? "admins" : "users";

  try {
    const hash = await bcrypt.hash(newPassword, 12);
    await query(
      `UPDATE ${tableName} SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2`,
      [hash, req.user.sub]
    );
    await logAudit(req.user.sub, req.user.email, "password_changed", { forced: true, role }, req);

    const userRes = await query(`SELECT * FROM ${tableName} WHERE id = $1`, [req.user.sub]);
    const user = userRes.rows[0];
    const tenantId = role === "super_admin" ? SUPER_ADMIN_TENANT : user.tenant_id;
    const token = signToken({ sub: user.id, email: user.email, role, tenantId, name: user.full_name });
    res.json({ token, role, name: user.full_name, email: user.email });
  } catch (err) {
    console.error("Change password error:", err.message);
    res.status(500).json({ error: "Password change failed" });
  }
});

// ─── Forgot password — request reset email ───────────────────────────────────

const forgotLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  message: { error: "Too many reset requests. Please try again later." },
});

router.post("/forgot-password", forgotLimiter, async (req, res) => {
  const { email } = req.body;
  if (!email) return res.json({ message: "If that email exists, a reset link has been sent." });

  const cleanEmail = email.toLowerCase().trim();

  try {
    // Find user across super_admins, admins, users
    let user = null;
    let role = null;

    const sa = await query("SELECT * FROM super_admins WHERE email = $1 AND is_active = true LIMIT 1", [cleanEmail]);
    if (sa.rows.length) { user = sa.rows[0]; role = "super_admin"; }
    else {
      const ad = await query("SELECT * FROM admins WHERE email = $1 AND is_active = true LIMIT 1", [cleanEmail]);
      if (ad.rows.length) { user = ad.rows[0]; role = "admin"; }
      else {
        const us = await query("SELECT * FROM users WHERE email = $1 AND is_active = true LIMIT 1", [cleanEmail]);
        if (us.rows.length) { user = us.rows[0]; role = "user"; }
      }
    }

    if (user) {
      await query("UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL", [user.id]);

      const token = crypto.randomBytes(32).toString("hex");
      await query(
        "INSERT INTO password_reset_tokens (user_id, token) VALUES ($1, $2)",
        [user.id, token]
      );

      await sendPasswordResetEmail(user.email, user.full_name, token);
      await logAudit(user.id, user.email, "password_reset_requested", { role }, req);
    }
  } catch (err) {
    console.error("Forgot password error:", err.message);
  }

  res.json({ message: "If that email exists, a reset link has been sent." });
});

// ─── Reset password — consume token ──────────────────────────────────────────

router.post("/reset-password/:token", async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }

  try {
    const tokenRes = await query(
      `SELECT prt.* FROM password_reset_tokens prt
       WHERE prt.token = $1 AND prt.used_at IS NULL AND prt.expires_at > now()`,
      [req.params.token]
    );

    if (!tokenRes.rows.length) {
      return res.status(400).json({ error: "Reset link is invalid or has expired." });
    }

    const { user_id } = tokenRes.rows[0];
    const hash = await bcrypt.hash(newPassword, 12);

    // Update matching record in super_admins, admins, or users
    let updated = await query(
      "UPDATE super_admins SET password_hash = $1, must_change_password = false, failed_login_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $2 RETURNING email",
      [hash, user_id]
    );
    if (!updated.rows.length) {
      updated = await query(
        "UPDATE admins SET password_hash = $1, must_change_password = false, failed_login_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $2 RETURNING email",
        [hash, user_id]
      );
    }
    if (!updated.rows.length) {
      updated = await query(
        "UPDATE users SET password_hash = $1, must_change_password = false, failed_login_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $2 RETURNING email",
        [hash, user_id]
      );
    }

    const email = updated.rows[0]?.email;
    await query("UPDATE password_reset_tokens SET used_at = now() WHERE token = $1", [req.params.token]);
    await logAudit(user_id, email, "password_reset_completed", {}, req);

    res.json({ message: "Password updated successfully. You can now log in." });
  } catch (err) {
    console.error("Reset password error:", err.message);
    res.status(500).json({ error: "Password reset failed" });
  }
});

// ─── /me — get current user info ─────────────────────────────────────────────

router.get("/me", requireAuth, async (req, res) => {
  const { sub, role } = req.user;
  try {
    let result;
    if (role === "super_admin") {
      result = await query(
        `SELECT sa.id, sa.email, sa.full_name, sa.avatar_url, 'super_admin' AS role,
                '${SUPER_ADMIN_TENANT}'::uuid AS tenant_id, sa.is_active,
                'Super Admin' AS company_name, 'enterprise' AS plan, true AS tenant_active
         FROM super_admins sa WHERE sa.id = $1`,
        [sub]
      );
    } else if (role === "admin") {
      result = await query(
        `SELECT a.id, a.email, a.full_name, a.avatar_url, 'admin' AS role, a.tenant_id, a.is_active,
                t.company_name, t.plan, t.is_active AS tenant_active
         FROM admins a
         LEFT JOIN tenants t ON t.id = a.tenant_id
         WHERE a.id = $1`,
        [sub]
      );
    } else {
      result = await query(
        `SELECT u.id, u.email, u.full_name, u.avatar_url, 'user' AS role, u.tenant_id, u.is_active,
                t.company_name, t.plan, t.is_active AS tenant_active
         FROM users u
         LEFT JOIN tenants t ON t.id = u.tenant_id
         WHERE u.id = $1`,
        [sub]
      );
    }

    if (!result.rows.length) return res.status(404).json({ error: "User not found" });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Logout ───────────────────────────────────────────────────────────────────

router.post("/logout", requireAuth, async (req, res) => {
  await logAudit(req.user.sub, req.user.email, "logout", {}, req);
  res.json({ success: true });
});

// ─── Invite Token: Validate ───────────────────────────────────────────────────

router.get("/invite/:token", async (req, res) => {
  try {
    const result = await query(
      `SELECT it.*, t.company_name
       FROM invite_tokens it
       LEFT JOIN tenants t ON t.id = it.tenant_id
       WHERE it.token = $1 AND it.used_at IS NULL AND it.expires_at > now()`,
      [req.params.token]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Invalid or expired invite link" });
    }
    const inv = result.rows[0];
    res.json({ email: inv.email, role: inv.role, companyName: inv.company_name, tenantId: inv.tenant_id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Invite Token: Redeem ─────────────────────────────────────────────────────

router.post("/invite/:token/redeem", async (req, res) => {
  const { password, fullName } = req.body;
  if (!password || password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });

  try {
    const invRes = await query(
      "SELECT * FROM invite_tokens WHERE token = $1 AND used_at IS NULL AND expires_at > now()",
      [req.params.token]
    );
    if (!invRes.rows.length) return res.status(404).json({ error: "Invalid or expired invite link" });

    const inv = invRes.rows[0];
    const hash = await bcrypt.hash(password, 12);
    let user;

    if (inv.role === "admin") {
      const userRes = await query(
        `INSERT INTO admins (email, password_hash, full_name, tenant_id, is_active)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (email, tenant_id) DO UPDATE
           SET password_hash = $2, full_name = COALESCE($3, admins.full_name), updated_at = now()
         RETURNING *`,
        [inv.email, hash, fullName || null, inv.tenant_id]
      );
      user = userRes.rows[0];
      user.role = "admin";
    } else {
      const userRes = await query(
        `INSERT INTO users (email, password_hash, full_name, tenant_id, invited_by, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (email, tenant_id) DO UPDATE
           SET password_hash = $2, full_name = COALESCE($3, users.full_name), updated_at = now()
         RETURNING *`,
        [inv.email, hash, fullName || null, inv.tenant_id, inv.invited_by]
      );
      user = userRes.rows[0];
      user.role = "user";
    }

    await query("UPDATE invite_tokens SET used_at = now() WHERE id = $1", [inv.id]);
    await logAudit(user.id, user.email, "invite_redeemed", { role: inv.role, inviteId: inv.id }, req);

    const token = signToken({ sub: user.id, email: user.email, role: user.role, tenantId: user.tenant_id, name: user.full_name });
    res.json({ token, role: user.role, name: user.full_name });
  } catch (err) {
    console.error("Invite redeem error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Send Invite Email ────────────────────────────────────────────────────────

export async function sendInviteEmail(toEmail, role, companyName, inviteToken) {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const inviteUrl = `${frontendUrl}/invite/${inviteToken}`;
  const roleLabel = role === "admin" ? "Administrator" : "Team Member";

  if (!process.env.SMTP_PASS || process.env.SMTP_PASS.includes("YOUR_GMAIL_APP_PASSWORD")) {
    console.log(`⚠️ SMTP not configured. Invite URL for ${toEmail}: ${inviteUrl}`);
    return { emailSent: false, inviteUrl, reason: "SMTP password not configured" };
  }

  try {
    const transporter = createTransporter();
    const productName = process.env.PRODUCT_NAME || "FlowForge";
    await transporter.sendMail({
      from: `"${productName}" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject: `You've been invited to ${productName} as ${roleLabel}`,
      html: inviteEmailHtml(productName, companyName, roleLabel, inviteUrl),
    });
    return { emailSent: true, inviteUrl };
  } catch (err) {
    console.error(`❌ Invite email failed for ${toEmail}:`, err.message);
    return { emailSent: false, inviteUrl, reason: err.message };
  }
}

// ─── Send Enquiry Notification Email ────────────────────────────────────────

export async function sendEnquiryEmail(toEmail, { name, email, subject, message }) {
  const productName = process.env.PRODUCT_NAME || "FlowForge";
  if (!process.env.SMTP_PASS || process.env.SMTP_PASS.includes("YOUR_GMAIL_APP_PASSWORD")) {
    console.log(`⚠️ SMTP not configured. Enquiry notification for ${toEmail} from ${email}: ${message.slice(0, 50)}...`);
    return { emailSent: false, reason: "SMTP password not configured" };
  }
  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"${productName} Enquiry" <${process.env.SMTP_USER}>`,
      to: toEmail,
      replyTo: email,
      subject: `[Enquiry] ${subject || "New Web Enquiry from " + (name || email)}`,
      html: `
        <div style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;background:#0f0f1a;color:#e2e8f0;border-radius:12px;overflow:hidden;border:1px solid #1e293b">
          <div style="background:linear-gradient(135deg,#059669,#10b981);padding:24px;text-align:center">
            <h1 style="margin:0;font-size:22px;color:white;font-weight:700">⚡ ${productName} - New Website Enquiry</h1>
          </div>
          <div style="padding:28px">
            <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);padding:16px;border-radius:8px;margin-bottom:20px">
              <p style="margin:4px 0;color:#94a3b8"><strong>From Name:</strong> <span style="color:#fff">${name || "Anonymous"}</span></p>
              <p style="margin:4px 0;color:#94a3b8"><strong>Visitor Email:</strong> <span style="color:#10b981">${email}</span></p>
              <p style="margin:4px 0;color:#94a3b8"><strong>Subject:</strong> <span style="color:#fff">${subject || "General Enquiry"}</span></p>
            </div>
            <div style="background:rgba(255,255,255,0.02);border-left:4px solid #10b981;padding:16px;border-radius:4px;margin-bottom:24px">
              <div style="font-size:11px;color:#64748b;text-transform:uppercase;margin-bottom:6px">Enquiry Message Content</div>
              <div style="color:#e2e8f0;white-space:pre-wrap;font-size:14px;line-height:1.6">${message}</div>
            </div>
            <p style="color:#64748b;font-size:12px;margin:0;text-align:center">
              This message was sent via the ${productName} contact form. Log into the Dashboard to view and respond.
            </p>
          </div>
        </div>
      `,
    });
    return { emailSent: true };
  } catch (err) {
    console.error(`❌ Enquiry email dispatch failed to ${toEmail}:`, err.message);
    return { emailSent: false, reason: err.message };
  }
}


// ─── Send Password Reset Email ────────────────────────────────────────────────

async function sendPasswordResetEmail(toEmail, name, token) {
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const resetUrl = `${frontendUrl}/reset-password/${token}`;
  const productName = process.env.PRODUCT_NAME || "FlowForge";

  if (!process.env.SMTP_PASS || process.env.SMTP_PASS.includes("YOUR_GMAIL_APP_PASSWORD")) {
    console.log(`⚠️ SMTP not configured. Reset URL for ${toEmail}: ${resetUrl}`);
    return;
  }

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"${productName}" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject: `Reset your ${productName} password`,
      html: `
        <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;background:#0f0f1a;color:#e2e8f0;border-radius:12px;overflow:hidden">
          <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center">
            <h1 style="margin:0;font-size:24px;color:white">${productName}</h1>
          </div>
          <div style="padding:32px">
            <h2 style="color:#a5b4fc;margin-top:0">Reset your password</h2>
            <p style="color:#94a3b8">Hi ${name || "there"},</p>
            <p style="color:#94a3b8;line-height:1.6">
              We received a request to reset your password. Click the button below to set a new one.
              This link expires in <strong style="color:#e2e8f0">1 hour</strong>.
            </p>
            <div style="text-align:center;margin:32px 0">
              <a href="${resetUrl}" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#8b5cf6);
                color:white;text-decoration:none;padding:14px 32px;border-radius:8px;font-weight:600">
                Reset Password →
              </a>
            </div>
            <p style="color:#64748b;font-size:12px;text-align:center">
              If you didn't request this, you can safely ignore this email.
            </p>
          </div>
        </div>
      `,
    });
    console.log(`✅ Password reset email sent to ${toEmail}`);
  } catch (err) {
    console.error(`❌ Reset email failed for ${toEmail}:`, err.message);
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function createTransporter() {
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST || "smtp.gmail.com",
    port:   parseInt(process.env.SMTP_PORT || "587"),
    secure: false,
    family: 4,
    auth:   { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function inviteEmailHtml(productName, companyName, roleLabel, inviteUrl) {
  return `
    <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;background:#0f0f1a;color:#e2e8f0;border-radius:12px;overflow:hidden">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px;text-align:center">
        <h1 style="margin:0;font-size:28px;color:white;font-weight:700">${productName}</h1>
        <p style="margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px">Workflow Automation Platform</p>
      </div>
      <div style="padding:32px">
        <h2 style="color:#a5b4fc;margin-top:0">You're invited! 🎉</h2>
        <p style="color:#94a3b8;line-height:1.6">
          You've been invited to join <strong style="color:#e2e8f0">${companyName || productName}</strong>
          as a <strong style="color:#a5b4fc">${roleLabel}</strong>.
        </p>
        <p style="color:#94a3b8;line-height:1.6">
          Click below to set up your account. This link expires in <strong style="color:#e2e8f0">7 days</strong>.
        </p>
        <div style="text-align:center;margin:32px 0">
          <a href="${inviteUrl}" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#8b5cf6);
            color:white;text-decoration:none;padding:14px 32px;border-radius:8px;font-weight:600;font-size:16px">
            Accept Invitation →
          </a>
        </div>
        <p style="color:#64748b;font-size:12px;text-align:center">
          If you didn't expect this, you can safely ignore it.
        </p>
      </div>
    </div>
  `;
}

// ─── Audit log helper ─────────────────────────────────────────────────────────

async function logAudit(userId, userEmail, action, metadata = {}, req = null) {
  try {
    const ip = req?.ip || req?.headers?.["x-forwarded-for"] || null;
    await query(
      "INSERT INTO audit_logs (user_id, user_email, action, metadata, ip_address) VALUES ($1, $2, $3, $4, $5)",
      [userId || null, userEmail || null, action, JSON.stringify(metadata), ip]
    );
  } catch (err) {
    console.error("Audit log failed:", err.message);
  }
}

export { logAudit };
export default router;
