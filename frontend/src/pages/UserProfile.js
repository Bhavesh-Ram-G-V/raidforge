import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const fmtRel  = (d) => {
  if (!d) return "Never";
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60)   return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};
const STATUS_COLOR = { success: "#22c55e", failed: "#ef4444", running: "#3b82f6", pending: "#f59e0b" };
const STATUS_BG    = { success: "rgba(34,197,94,0.1)", failed: "rgba(239,68,68,0.1)", running: "rgba(59,130,246,0.1)", pending: "rgba(245,158,11,0.1)" };
const PLAN_COLOR   = { standard: "#6366f1", pro: "#f59e0b", enterprise: "#22c55e" };

// ─── Strength meter (reused from ForcePasswordReset) ──────────────────────────
function strengthOf(pw) {
  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score; // 0-5
}
const STRENGTH_LABEL = ["", "Weak", "Fair", "Good", "Strong", "Very strong"];
const STRENGTH_COLOR = ["", "#ef4444", "#f59e0b", "#eab308", "#22c55e", "#10b981"];

function StrengthBar({ password }) {
  const s = strengthOf(password);
  if (!password) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: "flex", gap: 4 }}>
        {[1,2,3,4,5].map(i => (
          <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= s ? STRENGTH_COLOR[s] : "#1e293b", transition: "background 0.3s" }} />
        ))}
      </div>
      <div style={{ fontSize: 11, color: STRENGTH_COLOR[s], marginTop: 4 }}>{STRENGTH_LABEL[s]}</div>
    </div>
  );
}

// ─── Stat mini-card ────────────────────────────────────────────────────────────
function MiniStat({ icon, value, label, color = "#6366f1" }) {
  return (
    <div style={{
      background: "#111522", border: "1px solid #1e293b", borderRadius: 10,
      padding: "14px 18px", display: "flex", flexDirection: "column", gap: 4,
      flex: 1,
    }}>
      <div style={{ fontSize: 20 }}>{icon}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color }}>{value ?? "—"}</div>
      <div style={{ fontSize: 11, color: "#64748b", fontWeight: 500, letterSpacing: "0.05em", textTransform: "uppercase" }}>{label}</div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function UserProfile() {
  const { user: authUser, logout, authHeader, isUser, loading, login } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [tab, setTab] = useState("overview");

  // Edit name
  const [editName, setEditName]   = useState(false);
  const [nameVal, setNameVal]     = useState("");
  const [nameSaving, setNameSaving] = useState(false);

  // Change password
  const [curPwd, setCurPwd]       = useState("");
  const [newPwd, setNewPwd]       = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg]       = useState({ type: "", text: "" });
  const [showCur, setShowCur]     = useState(false);
  const [showNew, setShowNew]     = useState(false);

  // Toast
  const [toast, setToast] = useState("");
  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 4000); };

  // ── Auth guard ──
  useEffect(() => {
    if (!loading && !isUser) navigate("/user/login", { replace: true });
  }, [loading, isUser, navigate]);

  // ── Load profile ──
  const fetchProfile = useCallback(async () => {
    setFetching(true);
    try {
      const r = await fetch(`${API}/user/profile`, { headers: authHeader() });
      if (r.ok) {
        const d = await r.json();
        setProfile(d);
        setNameVal(d.user?.full_name || "");
      }
    } finally {
      setFetching(false);
    }
  }, [authHeader]);

  useEffect(() => { if (isUser) fetchProfile(); }, [isUser, fetchProfile]);

  // ── Save display name ──
  const saveName = async () => {
    if (!nameVal.trim()) return;
    setNameSaving(true);
    try {
      const r = await fetch(`${API}/user/profile`, {
        method: "PATCH",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: nameVal.trim() }),
      });
      if (r.ok) { showToast("✅ Display name updated"); fetchProfile(); setEditName(false); }
      else { const d = await r.json(); showToast(`❌ ${d.error}`); }
    } finally { setNameSaving(false); }
  };

  // ── Change password ──
  const changePassword = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: "", text: "" });
    if (!curPwd || !newPwd || !confirmPwd) {
      return setPwdMsg({ type: "error", text: "All fields are required." });
    }
    if (newPwd !== confirmPwd) {
      return setPwdMsg({ type: "error", text: "New passwords do not match." });
    }
    if (newPwd.length < 8) {
      return setPwdMsg({ type: "error", text: "Password must be at least 8 characters." });
    }
    setPwdSaving(true);
    try {
      const r = await fetch(`${API}/user/change-password`, {
        method: "POST",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd }),
      });
      const d = await r.json();
      if (r.ok) {
        setPwdMsg({ type: "success", text: "Password changed successfully!" });
        setCurPwd(""); setNewPwd(""); setConfirmPwd("");
      } else {
        setPwdMsg({ type: "error", text: d.error || "Failed to change password." });
      }
    } finally { setPwdSaving(false); }
  };

  if (loading || fetching || !profile) {
    return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;
  }

  const { user, tenant, execStats, recentExecs } = profile;
  const initials = (user.full_name || user.email || "?").slice(0, 2).toUpperCase();
  const planCol  = PLAN_COLOR[tenant.plan] || "#6366f1";
  const successRate = execStats.total > 0
    ? Math.round((execStats.successes / execStats.total) * 100)
    : null;

  return (
    <div style={{ minHeight: "100vh", background: "#0b0d14", fontFamily: "Inter, sans-serif", color: "#e2e8f0" }}>
      {/* Toast */}
      {toast && <div className="sad-toast">{toast}</div>}

      {/* ── Top Nav ── */}
      <nav style={{
        display: "flex", alignItems: "center", gap: 12, padding: "14px 28px",
        borderBottom: "1px solid #1e293b", background: "#0b0d14", position: "sticky", top: 0, zIndex: 100,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
          <span style={{ fontSize: 22 }}>⚡</span>
          <span style={{ fontWeight: 700, fontSize: 17, color: "#e2e8f0" }}>FlowForge</span>
          {tenant.company_name && (
            <>
              <span style={{ color: "#334155", fontSize: 18 }}>·</span>
              <span style={{ color: "#64748b", fontSize: 14 }}>{tenant.company_name}</span>
              <span style={{
                fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 20,
                background: `${planCol}20`, color: planCol, textTransform: "uppercase",
              }}>{tenant.plan}</span>
            </>
          )}
        </div>
        <button
          onClick={() => navigate("/app")}
          style={{
            padding: "7px 16px", background: "linear-gradient(135deg,#6366f1,#8b5cf6)",
            border: "none", borderRadius: 8, color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
          }}
        >⚡ Open Workflows</button>
        <button
          onClick={logout}
          style={{ padding: "7px 14px", background: "transparent", border: "1px solid #1e293b", borderRadius: 8, color: "#64748b", cursor: "pointer", fontSize: 13 }}
        >Sign Out</button>
      </nav>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "32px 24px" }}>

        {/* ── Profile Header ── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 20, padding: "24px 28px",
          background: "linear-gradient(135deg, #111522 0%, #141927 100%)",
          border: "1px solid #1e293b", borderRadius: 16, marginBottom: 24,
        }}>
          {/* Avatar */}
          <div style={{
            width: 72, height: 72, borderRadius: "50%", flexShrink: 0,
            background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 26, fontWeight: 700, color: "#fff",
            boxShadow: "0 0 0 3px rgba(99,102,241,0.3)",
          }}>{initials}</div>

          <div style={{ flex: 1 }}>
            {editName ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  className="sad-field-input"
                  style={{ fontSize: 18, fontWeight: 600, padding: "6px 12px", maxWidth: 280 }}
                  value={nameVal}
                  onChange={e => setNameVal(e.target.value)}
                  autoFocus
                  onKeyDown={e => { if (e.key === "Enter") saveName(); if (e.key === "Escape") setEditName(false); }}
                />
                <button onClick={saveName} disabled={nameSaving}
                  style={{ padding: "6px 14px", background: "#6366f1", border: "none", borderRadius: 7, color: "#fff", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
                  {nameSaving ? "…" : "Save"}
                </button>
                <button onClick={() => setEditName(false)}
                  style={{ padding: "6px 12px", background: "transparent", border: "1px solid #1e293b", borderRadius: 7, color: "#64748b", cursor: "pointer", fontSize: 13 }}>
                  Cancel
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
                  {user.full_name || "No display name"}
                </h1>
                <button
                  onClick={() => setEditName(true)}
                  style={{ background: "none", border: "none", color: "#6366f1", cursor: "pointer", fontSize: 13, padding: 0 }}
                >✏️ Edit</button>
              </div>
            )}
            <div style={{ color: "#64748b", fontSize: 14, marginTop: 4 }}>{user.email}</div>
            <div style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                🏢 {tenant.company_name || "No workspace"}
              </span>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                📅 Joined {fmtDate(user.created_at)}
              </span>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                🔐 Last login {fmtRel(user.last_login_at)}
              </span>
              {!tenant.is_active && (
                <span style={{ fontSize: 12, color: "#ef4444", fontWeight: 600 }}>
                  ⚠️ Workspace suspended
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── Stat Cards ── */}
        <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
          <MiniStat icon="✅" value={execStats.successes} label="Successful runs (30d)" color="#22c55e" />
          <MiniStat icon="❌" value={execStats.failures}  label="Failed runs (30d)"     color="#ef4444" />
          <MiniStat icon="📊" value={execStats.total}     label="Total runs (30d)"      color="#6366f1" />
          {successRate !== null && (
            <MiniStat icon="🎯" value={`${successRate}%`} label="Success rate"          color="#f59e0b" />
          )}
        </div>

        {/* ── Tabs ── */}
        <div style={{ display: "flex", gap: 2, marginBottom: 20, background: "#0f1117", borderRadius: 10, padding: 4, width: "fit-content" }}>
          {[
            { id: "overview",  label: "📊 Overview"  },
            { id: "security",  label: "🔑 Security"  },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding: "8px 18px", borderRadius: 7, border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600,
              background: tab === t.id ? "#1e293b" : "transparent",
              color: tab === t.id ? "#e2e8f0" : "#64748b",
              transition: "all 0.2s",
            }}>{t.label}</button>
          ))}
        </div>

        {/* ─── OVERVIEW TAB ─── */}
        {tab === "overview" && (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>Recent Workflow Runs</h2>
              <button
                onClick={() => navigate("/app")}
                style={{ padding: "7px 16px", background: "rgba(99,102,241,0.12)", border: "1px solid rgba(99,102,241,0.3)", borderRadius: 8, color: "#a5b4fc", cursor: "pointer", fontSize: 13, fontWeight: 600 }}
              >⚡ Open Builder</button>
            </div>

            {recentExecs.length === 0 ? (
              <div style={{
                padding: "40px 24px", background: "#111522", border: "1px solid #1e293b",
                borderRadius: 14, textAlign: "center",
              }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>⚡</div>
                <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No runs yet</div>
                <div style={{ color: "#64748b", fontSize: 14, marginBottom: 20 }}>
                  Build your first workflow and run it to see results here.
                </div>
                <button
                  onClick={() => navigate("/app")}
                  style={{
                    padding: "10px 24px", background: "linear-gradient(135deg,#6366f1,#8b5cf6)",
                    border: "none", borderRadius: 8, color: "#fff", fontWeight: 600, cursor: "pointer",
                  }}
                >Open Workflow Builder</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {recentExecs.map(exec => (
                  <div key={exec.id} style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "14px 18px",
                    background: "#111522", border: "1px solid #1e293b", borderRadius: 10,
                  }}>
                    <div style={{
                      width: 10, height: 10, borderRadius: "50%", flexShrink: 0,
                      background: STATUS_COLOR[exec.status] || "#64748b",
                      boxShadow: `0 0 6px ${STATUS_COLOR[exec.status] || "#64748b"}80`,
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {exec.workflow_name}
                      </div>
                      {exec.error && (
                        <div style={{ fontSize: 12, color: "#ef4444", background: "rgba(239,68,68,0.08)", padding: "2px 8px", borderRadius: 4, marginTop: 4 }}>
                          ❌ {exec.error}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", flex: "column", gap: 4, alignItems: "flex-end" }}>
                      <span style={{
                        fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
                        background: STATUS_BG[exec.status], color: STATUS_COLOR[exec.status],
                        textTransform: "uppercase",
                      }}>{exec.status}</span>
                      <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>{fmtRel(exec.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── SECURITY TAB ─── */}
        {tab === "security" && (
          <div>
            <div style={{
              background: "#111522", border: "1px solid #1e293b", borderRadius: 14, padding: "24px 28px",
            }}>
              <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 600 }}>Change Password</h2>
              <p style={{ margin: "0 0 24px", color: "#64748b", fontSize: 13 }}>
                Choose a strong password. You'll need your current password to confirm this change.
              </p>

              {pwdMsg.text && (
                <div style={{
                  marginBottom: 16, padding: "10px 14px", borderRadius: 8, fontSize: 13, fontWeight: 500,
                  background: pwdMsg.type === "success" ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
                  color: pwdMsg.type === "success" ? "#22c55e" : "#ef4444",
                  border: `1px solid ${pwdMsg.type === "success" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
                }}>
                  {pwdMsg.type === "success" ? "✅ " : "⚠️ "}{pwdMsg.text}
                </div>
              )}

              <form onSubmit={changePassword} style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 400 }}>
                {/* Current password */}
                <div className="sad-field">
                  <label className="sad-field-label">Current Password</label>
                  <div className="sa-input-wrap">
                    <input
                      className="sad-field-input sa-input"
                      type={showCur ? "text" : "password"}
                      value={curPwd}
                      onChange={e => setCurPwd(e.target.value)}
                      placeholder="Your current password"
                      autoComplete="current-password"
                    />
                    <button type="button" className="sa-pwd-toggle" onClick={() => setShowCur(v => !v)}>
                      {showCur ? "🙈" : "👁"}
                    </button>
                  </div>
                </div>

                {/* New password */}
                <div className="sad-field">
                  <label className="sad-field-label">New Password</label>
                  <div className="sa-input-wrap">
                    <input
                      className="sad-field-input sa-input"
                      type={showNew ? "text" : "password"}
                      value={newPwd}
                      onChange={e => setNewPwd(e.target.value)}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                    />
                    <button type="button" className="sa-pwd-toggle" onClick={() => setShowNew(v => !v)}>
                      {showNew ? "🙈" : "👁"}
                    </button>
                  </div>
                  <StrengthBar password={newPwd} />
                </div>

                {/* Confirm */}
                <div className="sad-field">
                  <label className="sad-field-label">Confirm New Password</label>
                  <input
                    className="sad-field-input"
                    type="password"
                    value={confirmPwd}
                    onChange={e => setConfirmPwd(e.target.value)}
                    placeholder="Repeat new password"
                    autoComplete="new-password"
                  />
                  {confirmPwd && newPwd !== confirmPwd && (
                    <div style={{ fontSize: 11, color: "#ef4444", marginTop: 4 }}>Passwords don't match</div>
                  )}
                </div>

                <button type="submit" disabled={pwdSaving || !curPwd || !newPwd || !confirmPwd}
                  style={{
                    padding: "11px", background: "linear-gradient(135deg,#6366f1,#8b5cf6)",
                    border: "none", borderRadius: 9, color: "#fff", fontWeight: 700, cursor: "pointer",
                    fontSize: 14, opacity: (pwdSaving || !curPwd || !newPwd || !confirmPwd) ? 0.5 : 1,
                    transition: "opacity 0.2s",
                  }}
                >
                  {pwdSaving ? "Updating…" : "🔑 Update Password"}
                </button>
              </form>

              {/* Forgot password link */}
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid #1e293b" }}>
                <a href="/forgot-password" style={{ fontSize: 13, color: "#6366f1", textDecoration: "none" }}>
                  Forgot your password? Reset it via email →
                </a>
              </div>
            </div>

            {/* Account info */}
            <div style={{
              marginTop: 16, background: "#111522", border: "1px solid #1e293b",
              borderRadius: 14, padding: "20px 28px",
            }}>
              <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 600 }}>Account Details</h3>
              <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "10px 16px", fontSize: 13 }}>
                <span style={{ color: "#64748b" }}>Email</span>
                <span>{user.email}</span>
                <span style={{ color: "#64748b" }}>Role</span>
                <span style={{ textTransform: "capitalize" }}>{user.role}</span>
                <span style={{ color: "#64748b" }}>Workspace</span>
                <span>{tenant.company_name || "—"}</span>
                <span style={{ color: "#64748b" }}>Plan</span>
                <span style={{ color: planCol, fontWeight: 700, textTransform: "uppercase", fontSize: 11 }}>{tenant.plan}</span>
                <span style={{ color: "#64748b" }}>Account since</span>
                <span>{fmtDate(user.created_at)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
