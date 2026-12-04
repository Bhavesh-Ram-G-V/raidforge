import jwt from "jsonwebtoken";
import { query } from "../db/index.js";

const JWT_SECRET = process.env.JWT_SECRET || "change-me-to-a-real-256-bit-secret-in-production";

// ─── Sign a JWT ───────────────────────────────────────────────────────────────
export function signToken(payload, expiresIn = "7d") {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

// ─── Verify + attach req.user (hard fail) ────────────────────────────────────
export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized — no token" });
  }
  const token = header.slice(7);
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Unauthorized — invalid or expired token" });
  }
}

// ─── Optional auth (never hard-fails) ────────────────────────────────────────
export function optionalAuth(req, res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    try {
      req.user = jwt.verify(header.slice(7), JWT_SECRET);
    } catch { /* ignore */ }
  }
  next();
}

// ─── Role guards ──────────────────────────────────────────────────────────────
export function requireSuperAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "super_admin") return res.status(403).json({ error: "Forbidden — super admin only" });
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (!["super_admin", "admin"].includes(req.user.role)) {
    return res.status(403).json({ error: "Forbidden — admin access required" });
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (!["super_admin", "admin", "user"].includes(req.user.role)) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
}

// ─── Blocks password-reset-scoped tokens from real endpoints ─────────────────
export function requireFullAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.scope === "password_reset") {
    return res.status(403).json({ error: "Please complete your password reset before continuing." });
  }
  next();
}

// ─── Checks tenant is still active on every request (not just at login) ───────
export async function requireTenantActive(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  // Super admins are never tenant-blocked
  if (req.user.role === "super_admin") return next();
  if (!req.user.tenantId) return res.status(403).json({ error: "No tenant associated with this account" });
  try {
    const result = await query("SELECT is_active FROM tenants WHERE id = $1", [req.user.tenantId]);
    if (!result.rows[0]?.is_active) {
      return res.status(403).json({ error: "Your company account has been suspended. Contact support." });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: "Could not verify tenant status" });
  }
}
