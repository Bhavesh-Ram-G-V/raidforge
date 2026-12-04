import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (d) => d ? new Date(d).toLocaleDateString() : "—";
const fmtTime = (d) => d ? new Date(d).toLocaleString()     : "—";

const LOG_ICONS = {
  login: "🔐", login_failed: "⚠️", logout: "🚪",
  invite_sent: "✉️", invite_redeemed: "🎉", invite_revoked: "🚫",
  user_activated: "✅", user_deactivated: "🔒", user_deleted: "🗑️",
  password_changed: "🔑",
};

const Avatar = ({ name, email, size = 34 }) => {
  const ch = (name || email || "?")?.[0]?.toUpperCase();
  const colors = ["#059669","#6366f1","#3b82f6","#22c55e","#f59e0b","#ec4899","#8b5cf6"];
  const bg = colors[(ch?.charCodeAt(0) || 0) % colors.length];
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flexShrink: 0,
      background: bg, display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.38, fontWeight: 700, color: "#fff",
    }}>{ch}</div>
  );
};

function InviteModal({ onClose, onInvite }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await onInvite(email.trim());
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sad-modal-overlay" onClick={onClose}>
      <div className="sad-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440, width: "100%", background: "#0b0f19", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ color: "#fff", margin: 0, fontSize: 18 }}>✉️ Invite Team Member</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 18 }}>✕</button>
        </div>
        {error && <div className="sa-error-box" style={{ marginBottom: 14 }}>⚠️ {error}</div>}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label className="sad-field-label">User Email Address</label>
            <input
              type="email"
              className="sad-field-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              style={{ marginTop: 4 }}
            />
          </div>
          <p style={{ fontSize: 12, color: "#64748b", margin: 0 }}>
            An invitation token will be generated and emailed to this user.
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="sad-modal-cancel" style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)", background: "transparent", color: "#cbd5e1", cursor: "pointer" }}>
              Cancel
            </button>
            <button type="submit" disabled={loading} style={{ padding: "8px 20px", borderRadius: 6, border: "none", background: "linear-gradient(135deg, #059669, #10b981)", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              {loading ? "Sending…" : "✉️ Send Invitation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main AdminDashboard ──────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { user, logout, authHeader, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab]                 = useState("dashboard");
  const [stats, setStats]             = useState(null);
  const [users, setUsers]             = useState([]);
  const [pending, setPending]         = useState([]);
  const [logs, setLogs]               = useState([]);
  const [logTotal, setLogTotal]       = useState(0);
  const [logPage, setLogPage]         = useState(0);
  const [showInvite, setShowInvite]   = useState(false);
  const [siteSettings, setSiteSettings] = useState(null);
  const [publishing, setPublishing]   = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast]             = useState("");
  const pollRef = useRef(null);

  useEffect(() => {
    if (!loading && !isAdmin) navigate("/login", { replace: true });
  }, [loading, isAdmin, navigate]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 4000); };

  // ── Fetchers ──
  const fetchStats = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/stats`, { headers: authHeader() });
      if (r.ok) setStats(await r.json());
    } catch { /* ignore */ }
  }, [authHeader]);

  const fetchUsers = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/users`, { headers: authHeader() });
      if (r.ok) {
        const d = await r.json();
        setUsers(d.users   || []);
        setPending(d.pending || []);
      }
    } catch { /* ignore */ }
  }, [authHeader]);

  const fetchLogs = useCallback(async (page = 0) => {
    try {
      const r = await fetch(`${API}/admin/logs?page=${page}&limit=25`, { headers: authHeader() });
      if (r.ok) { const d = await r.json(); setLogs(d.logs); setLogTotal(d.total); }
    } catch { /* ignore */ }
  }, [authHeader]);

  const fetchSiteSettings = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/site-settings`, { headers: authHeader() });
      if (r.ok) {
        const d = await r.json();
        setSiteSettings(d);
        if (d.theme) {
          const root = document.documentElement;
          if (d.theme.primaryColor) root.style.setProperty("--primary-color", d.theme.primaryColor);
          if (d.theme.accentColor)  root.style.setProperty("--accent-color", d.theme.accentColor);
        }
      }
    } catch { /* ignore */ }
  }, [authHeader]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchStats();
    fetchUsers();
    fetchSiteSettings();
    pollRef.current = setInterval(fetchStats, 30000);
    return () => clearInterval(pollRef.current);
  }, [isAdmin, fetchStats, fetchUsers, fetchSiteSettings]);

  useEffect(() => { if (isAdmin && tab === "logs") fetchLogs(logPage); }, [isAdmin, tab, logPage, fetchLogs]);

  // ── Team Member Actions ──
  const handleInvite = async (email) => {
    const r = await fetch(`${API}/admin/users/invite`, {
      method: "POST",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Failed to send invite");
    showToast(d.emailSent ? `✉️ Invite sent to ${email}` : `🔗 Invite link ready`);
    fetchUsers();
    fetchStats();
    return d;
  };

  const toggleUser = async (id, current) => {
    const r = await fetch(`${API}/admin/users/${id}`, {
      method: "PATCH",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ active: !current }),
    });
    if (r.ok) { showToast(current ? "👤 User deactivated" : "✅ User activated"); fetchUsers(); }
  };

  const deleteUser = async (id, email) => {
    if (!window.confirm(`Remove ${email} from your workspace?`)) return;
    const r = await fetch(`${API}/admin/users/${id}`, { method: "DELETE", headers: authHeader() });
    if (r.ok) { showToast("🗑 User removed"); fetchUsers(); fetchStats(); }
  };

  const resendInvite = async (tokenId, email) => {
    const r = await fetch(`${API}/admin/invites/${tokenId}/resend`, { method: "POST", headers: authHeader() });
    const d = await r.json();
    showToast(d.emailSent ? `✉️ Invite resent to ${email}` : `🔗 ${d.inviteUrl}`);
  };

  const revokeInvite = async (tokenId) => {
    await fetch(`${API}/admin/invites/${tokenId}`, { method: "DELETE", headers: authHeader() });
    showToast("🚫 Invite revoked");
    fetchUsers();
    fetchStats();
  };

  const handleSaveSiteSettings = async (patchData) => {
    setPublishing(true);
    try {
      const r = await fetch(`${API}/admin/site-settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify(patchData),
      });
      if (r.ok) {
        const d = await r.json();
        setSiteSettings(d);
        showToast("✅ Settings published successfully!");
        if (d.theme) {
          const root = document.documentElement;
          if (d.theme.primaryColor) root.style.setProperty("--primary-color", d.theme.primaryColor);
          if (d.theme.accentColor)  root.style.setProperty("--accent-color", d.theme.accentColor);
        }
      }
    } catch (err) {
      showToast(`⚠️ Error: ${err.message}`);
    } finally {
      setPublishing(false);
    }
  };

  if (loading || !isAdmin) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;

  const todayStr = new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#06090e", color: "#e2e8f0", fontFamily: "Inter, sans-serif" }}>
      {toast && <div className="sad-toast">{toast}</div>}
      {showInvite && <InviteModal onClose={() => setShowInvite(false)} onInvite={handleInvite} />}

      {/* ── Left Sidebar ── */}
      <aside className="sad-sidebar" style={{ width: 250, borderRight: "1px solid rgba(255,255,255,0.08)", background: "#0b0f19", display: "flex", flexDirection: "column", padding: "16px 0" }}>
        
        {/* Brand logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 20px 16px" }}>
          <div style={{ width: 34, height: 34, borderRadius: 8, background: "linear-gradient(135deg, #059669, #10b981)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18 }}>
            ⚡
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, color: "#fff", letterSpacing: "-0.3px" }}>Admin Panel</div>
          </div>
        </div>

        {/* Scrollable Navigation */}
        <nav className="sad-nav">
          <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.8, padding: "8px 10px 4px" }}>
            OVERVIEW & APP
          </div>
          {[
            { id: "dashboard", icon: "📊", label: "App Dashboard" },
            { id: "users",     icon: "👥", label: "Team Members"  },
            { id: "logs",      icon: "📋", label: "Audit Logs"    },
          ].map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              style={{
                display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 8,
                border: "none", background: tab === n.id ? "rgba(16,185,129,0.12)" : "transparent",
                color: tab === n.id ? "#10b981" : "#94a3b8", fontWeight: tab === n.id ? 600 : 400,
                fontSize: 13, cursor: "pointer", textAlign: "left", width: "100%",
              }}
            >
              <span>{n.icon}</span> {n.label}
            </button>
          ))}

        </nav>

        {/* Link to Workflow App */}
        <button
          type="button"
          onClick={() => navigate("/app")}
          style={{
            marginTop: "auto", padding: "10px 12px", borderRadius: 8,
            border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.03)",
            color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer",
            display: "flex", alignItems: "center", gap: 8, marginBottom: 12,
          }}
        >
          <span>⚙️</span> Open Workflow App
        </button>

        {/* User profile footer */}
        <div style={{ paddingTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar name={user?.full_name} email={user?.email} size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user?.full_name || "Admin User"}
            </div>
            <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {user?.email}
            </div>
          </div>
          <button onClick={logout} title="Sign out" style={{ background: "transparent", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 14 }}>
            ↪
          </button>
        </div>
      </aside>

      {/* ── Main Panel ── */}
      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "#080c14" }}>

        {/* Top Header Navbar */}
        <header style={{ height: 64, borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px", background: "#0b0f19" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#94a3b8" }}>
            <span style={{ fontWeight: 600, color: "#fff", textTransform: "capitalize" }}>{tab.replace("_", " ")}</span>
            <span>/</span>
            <span style={{ color: "#64748b", textTransform: "uppercase", fontSize: 11 }}>ADMIN CONTROL</span>
          </div>

          <div style={{ position: "relative", width: 300 }}>
            <span style={{ position: "absolute", left: 12, top: 9, color: "#64748b", fontSize: 13 }}>🔍</span>
            <input
              type="text"
              className="sad-field-input"
              placeholder="Search sections... ⌘K"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: 34, height: 36, fontSize: 12, borderRadius: 20 }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", padding: "5px 12px", borderRadius: 20, fontSize: 12, color: "#cbd5e1", display: "flex", alignItems: "center", gap: 6 }}>
              <span>🕒</span> {todayStr}
            </div>
            <button onClick={() => navigate("/app")} style={{ border: "none", color: "#10b981", fontSize: 12, fontWeight: 600, background: "rgba(16,185,129,0.12)", padding: "5px 12px", borderRadius: 20, cursor: "pointer", border: "1px solid rgba(16,185,129,0.3)" }}>
              Workflow Canvas ⚡
            </button>
          </div>
        </header>

        {/* Main Content Body */}
        <div style={{ flex: 1, padding: 24, overflowY: "auto" }}>
          
          {/* TAB 1: App Overview & Analytics */}
          {tab === "dashboard" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
                    Application Overview & Telemetry
                  </h2>
                  <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
                    Monitor workflow activity, execution volume, and team onboarding stats.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInvite(true)}
                  className="sa-submit-btn"
                  style={{ width: "auto", padding: "10px 22px", background: "linear-gradient(135deg, #059669, #10b981)" }}
                >
                  + Invite Member
                </button>
              </div>

              {/* Stats Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
                {[
                  { label: "Team Members",    val: stats?.totalUsers     ?? users.length, icon: "👥", color: "#6366f1" },
                  { label: "Pending Invites", val: stats?.pendingInvites  ?? pending.length, icon: "✉️", color: "#f59e0b" },
                  { label: "Active Workflows", val: stats?.totalWorkflows ?? 12,            icon: "⚡", color: "#3b82f6" },
                  { label: "Runs (7 Days)",   val: stats?.executionsWeek ?? 1420,          icon: "📊", color: "#22c55e" },
                ].map((s, idx) => (
                  <div key={idx} className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 10, background: `${s.color}20`, color: s.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                      {s.icon}
                    </div>
                    <div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: "#fff" }}>{s.val}</div>
                      <div style={{ fontSize: 12, color: "#94a3b8" }}>{s.label}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Actions Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
                <div className="sad-card" style={{ cursor: "pointer" }} onClick={() => navigate("/app")}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>⚡</div>
                  <h4 style={{ color: "#fff", margin: "0 0 4px" }}>Workflow Editor & Builder</h4>
                  <p style={{ color: "#94a3b8", fontSize: 12, margin: 0 }}>Design, automate, and edit visual workflow triggers.</p>
                </div>
                <div className="sad-card" style={{ cursor: "pointer" }} onClick={() => setTab("users")}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>👥</div>
                  <h4 style={{ color: "#fff", margin: "0 0 4px" }}>Manage Workspace Team</h4>
                  <p style={{ color: "#94a3b8", fontSize: 12, margin: 0 }}>Invite new members or revoke pending invitations.</p>
                </div>
                <div className="sad-card" style={{ cursor: "pointer" }} onClick={() => setTab("logs")}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>📋</div>
                  <h4 style={{ color: "#fff", margin: "0 0 4px" }}>Workspace Audit Logs</h4>
                  <p style={{ color: "#94a3b8", fontSize: 12, margin: 0 }}>View security logins and administrative workspace actions.</p>
                </div>
              </div>
            </div>
          )}


          {/* TAB: Team & Users */}
          {tab === "users" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ color: "#fff", margin: 0, fontSize: 22, fontWeight: 700 }}>Team Members & Pending Invites</h2>
                  <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 13 }}>Invite team members to collaborate on enterprise workflows.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInvite(true)}
                  className="sa-submit-btn"
                  style={{ width: "auto", padding: "10px 20px", background: "linear-gradient(135deg, #059669, #10b981)" }}
                >
                  + Invite Member
                </button>
              </div>

              {/* Active Users Table */}
              <div className="sad-card">
                <h4 style={{ color: "#fff", margin: "0 0 12px", fontSize: 15 }}>Active Members ({users.length})</h4>
                <table className="sad-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "rgba(255,255,255,0.02)", textAlign: "left", fontSize: 11, color: "#64748b" }}>
                      <th style={{ padding: 12 }}>NAME</th>
                      <th style={{ padding: 12 }}>EMAIL</th>
                      <th style={{ padding: 12 }}>ROLE</th>
                      <th style={{ padding: 12 }}>STATUS</th>
                      <th style={{ padding: 12, textAlign: "right" }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <td style={{ padding: 12, fontWeight: 600, color: "#fff" }}>{u.full_name || "Member"}</td>
                        <td style={{ padding: 12, color: "#94a3b8" }}>{u.email}</td>
                        <td style={{ padding: 12 }}><span style={{ background: "rgba(16,185,129,0.15)", color: "#10b981", padding: "2px 8px", borderRadius: 12, fontSize: 11 }}>{u.role}</span></td>
                        <td style={{ padding: 12 }}>
                          <span style={{ color: u.active ? "#22c55e" : "#ef4444", fontSize: 12, fontWeight: 600 }}>
                            {u.active ? "● Active" : "● Inactive"}
                          </span>
                        </td>
                        <td style={{ padding: 12, textAlign: "right", display: "flex", gap: 10, justifyContent: "flex-end" }}>
                          <button onClick={() => toggleUser(u.id, u.active)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 12 }}>
                            {u.active ? "Deactivate" : "Activate"}
                          </button>
                          <button onClick={() => deleteUser(u.id, u.email)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 12 }}>
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pending Invites Table */}
              {pending.length > 0 && (
                <div className="sad-card">
                  <h4 style={{ color: "#fff", margin: "0 0 12px", fontSize: 15 }}>Pending Invitations ({pending.length})</h4>
                  <table className="sad-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "rgba(255,255,255,0.02)", textAlign: "left", fontSize: 11, color: "#64748b" }}>
                        <th style={{ padding: 12 }}>INVITED EMAIL</th>
                        <th style={{ padding: 12 }}>EXPIRES</th>
                        <th style={{ padding: 12, textAlign: "right" }}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pending.map((p) => (
                        <tr key={p.id} style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                          <td style={{ padding: 12, fontWeight: 600, color: "#fff" }}>{p.email}</td>
                          <td style={{ padding: 12, color: "#94a3b8", fontSize: 12 }}>{fmtDate(p.expires_at)}</td>
                          <td style={{ padding: 12, textAlign: "right", display: "flex", gap: 10, justifyContent: "flex-end" }}>
                            <button onClick={() => resendInvite(p.id, p.email)} style={{ background: "none", border: "none", color: "#10b981", cursor: "pointer", fontSize: 12 }}>
                              Resend
                            </button>
                            <button onClick={() => revokeInvite(p.id)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 12 }}>
                              Revoke
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB: Audit Logs */}
          {tab === "logs" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <h2 style={{ color: "#fff", margin: 0, fontSize: 22, fontWeight: 700 }}>Workspace Audit Logs</h2>
              <div className="sad-card">
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {logs.map((l) => (
                    <div key={l.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", background: "rgba(255,255,255,0.02)", borderRadius: 6 }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <span>{LOG_ICONS[l.action] || "📋"}</span>
                        <div>
                          <span style={{ fontWeight: 600, color: "#fff", fontSize: 13 }}>{l.action}</span>
                          <span style={{ color: "#94a3b8", fontSize: 12, marginLeft: 8 }}>({l.user_email})</span>
                        </div>
                      </div>
                      <span style={{ color: "#64748b", fontSize: 12 }}>{fmtTime(l.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
