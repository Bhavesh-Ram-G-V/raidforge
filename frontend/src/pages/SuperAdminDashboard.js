import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import ThemeSettings from "../components/admin/ThemeSettings";
import SeoManagement from "../components/admin/SeoManagement";
import ContactManagement from "../components/admin/ContactManagement";
import CsrManagement from "../components/admin/CsrManagement";
import KnowledgeHubManagement from "../components/admin/KnowledgeHubManagement";
import AboutUsManagement from "../components/admin/AboutUsManagement";
import HomeManagement from "../components/admin/HomeManagement";
import ServicesManagement from "../components/admin/ServicesManagement";
import CaseStudiesManagement from "../components/admin/CaseStudiesManagement";
import CoursesManagement from "../components/admin/CoursesManagement";

const API = process.env.REACT_APP_API_URL || "/api";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate  = (d) => d ? new Date(d).toLocaleDateString() : "—";
const fmtTime  = (d) => d ? new Date(d).toLocaleString()     : "—";
const planColor = { standard: "#6366f1", pro: "#f59e0b", enterprise: "#22c55e" };

const LOG_ICONS = {
  login: "🔐", login_failed: "⚠️", logout: "🚪",
  invite_sent: "✉️", invite_redeemed: "🎉", invite_revoked: "🚫",
  tenant_activated: "✅", tenant_deactivated: "🔒", tenant_deleted: "🗑️",
  password_changed: "🔑", password_reset_requested: "📧", password_reset_completed: "🔑",
  impersonation_started: "👤", settings_updated: "⚙️",
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }) {
  return (
    <div className="sad-stat-card" style={{ "--card-color": color }}>
      <div className="sad-stat-icon">{icon}</div>
      <div className="sad-stat-value">{value ?? "—"}</div>
      <div className="sad-stat-label">{label}</div>
      {sub && <div className="sad-stat-sub">{sub}</div>}
    </div>
  );
}

function ImpersonationBanner({ data, onEnd }) {
  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 9999,
      background: "linear-gradient(90deg, #f59e0b, #ef4444)",
      padding: "10px 24px", display: "flex", alignItems: "center", gap: 12,
      boxShadow: "0 2px 16px rgba(0,0,0,0.4)",
    }}>
      <span style={{ fontSize: 18 }}>👤</span>
      <div style={{ flex: 1, color: "#fff", fontSize: 14, fontWeight: 600 }}>
        Impersonating <strong>{data.adminEmail}</strong> · {data.companyName}
        <span style={{ fontWeight: 400, marginLeft: 8, opacity: 0.85 }}>
          — Session expires in 30 min
        </span>
      </div>
      <button
        onClick={onEnd}
        style={{
          background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.4)",
          color: "#fff", padding: "5px 14px", borderRadius: 6, cursor: "pointer",
          fontWeight: 600, fontSize: 13,
        }}
      >
        ✕ End Impersonation
      </button>
    </div>
  );
}

function TenantDetailSlideOver({ tenantId, authHeader, onClose, onToggle, onDelete, showToast }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/super-admin/tenants/${tenantId}`, { headers: authHeader() });
      if (r.ok) setDetail(await r.json());
    } finally { setLoading(false); }
  }, [tenantId, authHeader]);

  useEffect(() => { load(); }, [load]);

  const revokeInvite = async (tokenId) => {
    await fetch(`${API}/super-admin/tenants/${tenantId}/invites/${tokenId}`, {
      method: "DELETE", headers: authHeader(),
    });
    showToast("🚫 Invite revoked");
    load();
  };

  const resendInvite = async (email) => {
    const r = await fetch(`${API}/super-admin/resend-invite`, {
      method: "POST",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ email, tenantId }),
    });
    const d = await r.json();
    showToast(d.emailSent ? `✉️ Invite resent to ${email}` : `🔗 Invite URL: ${d.inviteUrl}`);
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 500, display: "flex",
    }}>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{ flex: 1, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)" }}
      />
      {/* Panel */}
      <div style={{
        width: 520, background: "#0f1117", borderLeft: "1px solid #1e293b",
        display: "flex", flexDirection: "column", overflowY: "auto",
        animation: "slideInRight 0.2s ease",
      }}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid #1e293b", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ margin: 0, color: "#e2e8f0", fontSize: 18 }}>
            {loading ? "Loading…" : detail?.tenant?.company_name}
          </h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 20 }}>✕</button>
        </div>

        {loading && <div style={{ padding: 40, textAlign: "center", color: "#64748b" }}>Loading…</div>}

        {!loading && detail && (
          <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Status + Actions */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={() => { onToggle(detail.tenant.id, detail.tenant.is_active); onClose(); }}
                style={{
                  padding: "7px 16px", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 13,
                  background: detail.tenant.is_active ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.15)",
                  color: detail.tenant.is_active ? "#ef4444" : "#22c55e",
                }}
              >
                {detail.tenant.is_active ? "🔒 Suspend" : "✅ Activate"}
              </button>
              <button
                onClick={() => { if (window.confirm("Delete this company and all its data?")) { onDelete(detail.tenant.id); onClose(); } }}
                style={{ padding: "7px 16px", borderRadius: 8, border: "1px solid rgba(239,68,68,0.3)", background: "transparent", color: "#ef4444", cursor: "pointer", fontWeight: 600, fontSize: 13 }}
              >
                🗑 Delete Company
              </button>
            </div>

            {/* Tenant Info */}
            <InfoGrid rows={[
              ["Company", detail.tenant.company_name],
              ["Plan", <span style={{ color: planColor[detail.tenant.plan] || "#6366f1", fontWeight: 700, textTransform: "uppercase", fontSize: 12 }}>{detail.tenant.plan}</span>],
              ["Status", detail.tenant.is_active ? <span style={{ color: "#22c55e" }}>● Active</span> : <span style={{ color: "#ef4444" }}>● Suspended</span>],
              ["Admin Email", detail.tenant.admin_email || "No admin yet"],
              ["Admin Last Login", fmtDate(detail.tenant.admin_last_login)],
              ["Created", fmtDate(detail.tenant.created_at)],
            ]} />

            {/* Users */}
            <div>
              <SectionLabel>Users ({detail.users.length})</SectionLabel>
              {detail.users.length === 0
                ? <EmptyNote>No users yet</EmptyNote>
                : detail.users.map(u => (
                  <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #1e293b" }}>
                    <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#1e293b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "#6366f1" }}>
                      {(u.full_name || u.email)?.[0]?.toUpperCase()}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "#e2e8f0", fontSize: 13 }}>{u.full_name || u.email}</div>
                      <div style={{ color: "#64748b", fontSize: 11 }}>{u.email} · {u.role} · Last login {fmtDate(u.last_login_at)}</div>
                    </div>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 4, background: u.is_active ? "rgba(34,197,94,0.12)" : "rgba(239,68,68,0.12)", color: u.is_active ? "#22c55e" : "#ef4444" }}>
                      {u.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                ))
              }
            </div>

            {/* Invites */}
            <div>
              <SectionLabel>Invite History ({detail.invites.length})</SectionLabel>
              {detail.invites.length === 0
                ? <EmptyNote>No invites sent</EmptyNote>
                : detail.invites.map(inv => (
                  <div key={inv.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: "1px solid #1e293b" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ color: "#e2e8f0", fontSize: 13 }}>{inv.email}</div>
                      <div style={{ color: "#64748b", fontSize: 11 }}>
                        {inv.role} · Sent {fmtDate(inv.created_at)} · Expires {fmtDate(inv.expires_at)}
                      </div>
                    </div>
                    {inv.used_at
                      ? <span style={{ fontSize: 11, color: "#22c55e" }}>✅ Accepted</span>
                      : new Date(inv.expires_at) < new Date()
                        ? <span style={{ fontSize: 11, color: "#ef4444" }}>Expired</span>
                        : (
                          <div style={{ display: "flex", gap: 6 }}>
                            <TinyBtn onClick={() => resendInvite(inv.email)}>Resend</TinyBtn>
                            <TinyBtn red onClick={() => revokeInvite(inv.id)}>Revoke</TinyBtn>
                          </div>
                        )
                    }
                  </div>
                ))
              }
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Small reusable atoms
const SectionLabel = ({ children }) => (
  <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>{children}</div>
);
const EmptyNote = ({ children }) => (
  <div style={{ color: "#64748b", fontSize: 13, padding: "8px 0" }}>{children}</div>
);
const TinyBtn = ({ children, onClick, red }) => (
  <button onClick={onClick} style={{
    padding: "3px 10px", borderRadius: 5, border: `1px solid ${red ? "rgba(239,68,68,0.3)" : "rgba(99,102,241,0.3)"}`,
    background: "transparent", color: red ? "#ef4444" : "#6366f1",
    cursor: "pointer", fontSize: 11, fontWeight: 600,
  }}>{children}</button>
);
const InfoGrid = ({ rows }) => (
  <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: "10px 16px" }}>
    {rows.map(([label, value], i) => (
      <React.Fragment key={i}>
        <div style={{ color: "#64748b", fontSize: 12 }}>{label}</div>
        <div style={{ color: "#e2e8f0", fontSize: 13 }}>{value}</div>
      </React.Fragment>
    ))}
  </div>
);

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export default function SuperAdminDashboard() {
  const { user, logout, authHeader, isSuperAdmin, loading, impersonation, startImpersonation, endImpersonation } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("tenants");

  // Stats
  const [stats, setStats]       = useState(null);
  const [timeline, setTimeline] = useState([]);

  // Tenants
  const [tenants, setTenants]           = useState([]);
  const [tenantsTotal, setTenantsTotal] = useState(0);
  const [search, setSearch]             = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter]     = useState("all");
  const [tenantsPage, setTenantsPage]   = useState(0);
  const PAGE_SIZE = 10;

  // Tenant detail slide-over
  const [detailTenantId, setDetailTenantId] = useState(null);

  // Invite modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm]           = useState({ companyName: "", adminEmail: "", plan: "standard" });
  const [inviting, setInviting]               = useState(false);
  const [inviteMsg, setInviteMsg]             = useState("");
  const [createdInvite, setCreatedInvite]     = useState(null);

  // Logs
  const [logs, setLogs]           = useState([]);
  const [logTotal, setLogTotal]   = useState(0);
  const [logPage, setLogPage]     = useState(0);
  const [logAction, setLogAction] = useState("");
  const [logActor, setLogActor]   = useState("");
  const [logFrom, setLogFrom]     = useState("");
  const [logTo, setLogTo]         = useState("");

  // Settings
  const [settings, setSettings]             = useState({});
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMsg, setSettingsMsg]       = useState("");

  // Site Management Settings
  const [siteSettings, setSiteSettings]     = useState(null);
  const [publishing, setPublishing]         = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState("");
  const pollRef = useRef(null);

  const showToast = (msg) => { setToastMsg(msg); setTimeout(() => setToastMsg(""), 4000); };

  // ── Auth guard ──
  useEffect(() => {
    if (!loading && !isSuperAdmin) navigate("/", { replace: true });
  }, [loading, isSuperAdmin, navigate]);

  // ── Fetch stats ──
  const fetchStats = useCallback(async () => {
    try {
      const [sr, tr] = await Promise.all([
        fetch(`${API}/super-admin/stats`,           { headers: authHeader() }),
        fetch(`${API}/super-admin/stats/timeline`,  { headers: authHeader() }),
      ]);
      if (sr.ok) setStats(await sr.json());
      if (tr.ok) setTimeline(await tr.json());
    } catch { /* ignore */ }
  }, [authHeader]);

  // ── Fetch tenants ──
  const fetchTenants = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        search, status: statusFilter, plan: planFilter,
        page: tenantsPage, limit: PAGE_SIZE,
      });
      const r = await fetch(`${API}/super-admin/tenants?${params}`, { headers: authHeader() });
      if (r.ok) {
        const d = await r.json();
        setTenants(d.tenants);
        setTenantsTotal(d.total);
      }
    } catch { /* ignore */ }
  }, [authHeader, search, statusFilter, planFilter, tenantsPage]);

  // ── Fetch logs ──
  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: logPage, limit: 25 });
      if (logAction) params.set("action", logAction);
      if (logActor)  params.set("actor",  logActor);
      if (logFrom)   params.set("from",   logFrom);
      if (logTo)     params.set("to",     logTo);
      const r = await fetch(`${API}/super-admin/logs?${params}`, { headers: authHeader() });
      if (r.ok) { const d = await r.json(); setLogs(d.logs); setLogTotal(d.total); }
    } catch { /* ignore */ }
  }, [authHeader, logPage, logAction, logActor, logFrom, logTo]);

  // ── Fetch settings ──
  const fetchSettings = useCallback(async () => {
    try {
      const r = await fetch(`${API}/super-admin/settings`, { headers: authHeader() });
      if (r.ok) setSettings(await r.json());
    } catch { /* ignore */ }
  }, [authHeader]);

  const fetchSiteSettings = useCallback(async () => {
    try {
      const r = await fetch(`${API}/admin/site-settings`, { headers: authHeader() });
      if (r.ok) setSiteSettings(await r.json());
    } catch { /* ignore */ }
  }, [authHeader]);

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
        showToast("✅ Site settings published!");
      }
    } catch (err) {
      showToast(`⚠️ Error: ${err.message}`);
    } finally {
      setPublishing(false);
    }
  };

  // ── Initial loads + polling ──
  useEffect(() => {
    if (!isSuperAdmin) return;
    fetchStats();
    pollRef.current = setInterval(fetchStats, 30000);
    return () => clearInterval(pollRef.current);
  }, [isSuperAdmin, fetchStats]);

  useEffect(() => { if (isSuperAdmin) fetchTenants(); }, [isSuperAdmin, fetchTenants]);
  useEffect(() => { if (isSuperAdmin && tab === "logs") fetchLogs(); }, [isSuperAdmin, tab, fetchLogs]);
  useEffect(() => { if (isSuperAdmin && tab === "settings") fetchSettings(); }, [isSuperAdmin, tab, fetchSettings]);
  useEffect(() => { if (isSuperAdmin) fetchSiteSettings(); }, [isSuperAdmin, fetchSiteSettings]);

  // ── Reset page when filters change ──
  useEffect(() => setTenantsPage(0), [search, statusFilter, planFilter]);
  useEffect(() => setLogPage(0), [logAction, logActor, logFrom, logTo]);

  // ── Actions ──
  const toggleTenant = async (id, current) => {
    try {
      const r = await fetch(`${API}/super-admin/tenants/${id}/activate`, {
        method: "PATCH",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ active: !current }),
      });
      if (r.ok) { showToast(`Tenant ${!current ? "activated ✅" : "suspended 🔒"}`); fetchTenants(); fetchStats(); }
    } catch { /* ignore */ }
  };

  const deleteTenant = async (id) => {
    try {
      await fetch(`${API}/super-admin/tenants/${id}`, { method: "DELETE", headers: authHeader() });
      showToast("🗑 Company deleted");
      fetchTenants();
      fetchStats();
    } catch { /* ignore */ }
  };

  const handleImpersonate = async (tenantId) => {
    try {
      const r = await fetch(`${API}/super-admin/tenants/${tenantId}/impersonate`, {
        method: "POST", headers: authHeader(),
      });
      if (!r.ok) { const d = await r.json(); showToast(`❌ ${d.error}`); return; }
      const data = await r.json();
      startImpersonation(data);
      showToast(`👤 Now viewing as ${data.adminEmail} (${data.companyName})`);
    } catch (err) {
      showToast("❌ Impersonation failed");
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    setInviteMsg("");
    if (!inviteForm.companyName.trim() || !inviteForm.adminEmail.trim()) {
      return setInviteMsg("Company name and admin email are required.");
    }
    setInviting(true);
    try {
      const r = await fetch(`${API}/super-admin/tenants`, {
        method: "POST",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify(inviteForm),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      if (d.inviteUrl) setCreatedInvite({ email: inviteForm.adminEmail, company: inviteForm.companyName, url: d.inviteUrl, emailSent: d.emailSent, reason: d.reason });
      showToast(d.emailSent ? `✉️ Invite sent to ${inviteForm.adminEmail}` : "🎉 Company created! Invite link ready.");
      setShowInviteModal(false);
      setInviteForm({ companyName: "", adminEmail: "", plan: "standard" });
      fetchTenants();
      fetchStats();
    } catch (err) {
      setInviteMsg(err.message);
    } finally {
      setInviting(false);
    }
  };

  const saveSetting = async (key, value) => {
    setSettingsSaving(true);
    setSettingsMsg("");
    try {
      const r = await fetch(`${API}/super-admin/settings`, {
        method: "PATCH",
        headers: { ...authHeader(), "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      });
      if (r.ok) { setSettingsMsg("✅ Saved"); setTimeout(() => setSettingsMsg(""), 2000); }
    } catch { setSettingsMsg("❌ Save failed"); } finally { setSettingsSaving(false); }
  };

  if (loading || !isSuperAdmin) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;

  const totalPages = Math.ceil(tenantsTotal / PAGE_SIZE);
  const logTotalPages = Math.ceil(logTotal / 25);

  return (
    <div className="sad-root" style={{ paddingTop: impersonation ? 48 : 0 }}>
      {/* Impersonation Banner */}
      {impersonation && <ImpersonationBanner data={impersonation} onEnd={endImpersonation} />}

      {/* Toast */}
      {toastMsg && <div className="sad-toast">{toastMsg}</div>}

      {/* Tenant Detail Slide-Over */}
      {detailTenantId && (
        <TenantDetailSlideOver
          tenantId={detailTenantId}
          authHeader={authHeader}
          onClose={() => setDetailTenantId(null)}
          onToggle={(id, cur) => { toggleTenant(id, cur); }}
          onDelete={(id) => { deleteTenant(id); }}
          showToast={showToast}
        />
      )}

      {/* Sidebar */}
      <aside className="sad-sidebar">
        <div className="sad-sidebar-brand">
          <span className="sad-sidebar-logo">⚡</span>
          <span className="sad-sidebar-name">FlowForge</span>
        </div>
        <div className="sad-sidebar-label">Super Admin</div>
        <nav className="sad-nav">
          <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.8, padding: "8px 10px 4px" }}>
            PLATFORM
          </div>
          {[
            { id: "tenants",  icon: "🏢", label: "Tenants"    },
            { id: "logs",     icon: "📋", label: "Audit Logs" },
            { id: "settings", icon: "⚙️", label: "Settings"   },
          ].map(n => (
            <button key={n.id}
              className={`sad-nav-btn ${tab === n.id ? "sad-nav-btn--active" : ""}`}
              onClick={() => setTab(n.id)}
            >
              <span>{n.icon}</span> {n.label}
            </button>
          ))}

          <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: 0.8, padding: "16px 10px 4px" }}>
            WEBSITE MANAGEMENT
          </div>
          {[
            { id: "home",          icon: "🏠", label: "Home Hero"      },
            { id: "about",         icon: "ℹ️", label: "About Us"       },
            { id: "services",      icon: "🧰", label: "Services"       },
            { id: "case_studies",  icon: "📄", label: "Case Studies"   },
            { id: "knowledge_hub", icon: "📖", label: "Knowledge Hub"  },
            { id: "courses",       icon: "🎓", label: "Our Courses"    },
            { id: "csr",           icon: "💚", label: "CSR & ESG"      },
            { id: "contact",       icon: "✉️", label: "Contact"        },
            { id: "seo",           icon: "🔍", label: "SEO Management" },
            { id: "theme",         icon: "🎨", label: "Theme Settings" },
          ].map(n => (
            <button key={n.id}
              className={`sad-nav-btn ${tab === n.id ? "sad-nav-btn--active" : ""}`}
              onClick={() => setTab(n.id)}
            >
              <span>{n.icon}</span> {n.label}
            </button>
          ))}
        </nav>
        <div className="sad-sidebar-user">
          <div className="sad-user-avatar">{user?.full_name?.[0]?.toUpperCase() || "S"}</div>
          <div className="sad-user-info">
            <div className="sad-user-name">{user?.full_name || "Super Admin"}</div>
            <div className="sad-user-email">{user?.email}</div>
          </div>
          <button className="sad-logout-btn" onClick={logout} title="Sign out">⏻</button>
        </div>
      </aside>

      {/* Main */}
      <main className="sad-main">

        {/* ── Stats Grid ── */}
        <div className="sad-stats-grid">
          <StatCard label="Total Companies"   value={stats?.totalTenants}    icon="🏢" color="#6366f1" />
          <StatCard label="Suspended"         value={stats?.suspendedTenants} icon="🔒" color="#ef4444" sub={stats?.suspendedTenants > 0 ? "Need attention" : "All clear"} />
          <StatCard label="Active Admins"     value={stats?.activeAdmins}    icon="👤" color="#22c55e" />
          <StatCard label="Total Users"       value={stats?.totalUsers}      icon="👥" color="#3b82f6" />
          <StatCard label="Logins (24h)"      value={stats?.loginsLast24h}   icon="📊" color="#f59e0b" />
        </div>

        {/* ── Growth Chart ── */}
        {timeline.length > 0 && (
          <div className="sad-chart-card">
            <div className="sad-chart-title">New Companies — Last 12 Weeks</div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={timeline} margin={{ top: 5, right: 16, bottom: 5, left: -20 }}>
                <defs>
                  <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="week" tick={{ fill: "#64748b", fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "#0f1117", border: "1px solid #1e293b", borderRadius: 8, color: "#e2e8f0" }}
                  labelStyle={{ color: "#a5b4fc" }}
                />
                <Area type="monotone" dataKey="signups" stroke="#6366f1" strokeWidth={2}
                  fill="url(#chartGrad)" dot={{ fill: "#6366f1", r: 3 }} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* ─── TENANTS TAB ─── */}
        {tab === "tenants" && (
          <section className="sad-section">
            <div className="sad-section-header">
              <div>
                <h2 className="sad-section-title">Companies</h2>
                <p className="sad-section-sub">{tenantsTotal} total · showing page {tenantsPage + 1} of {totalPages || 1}</p>
              </div>
              <button className="sad-invite-btn" onClick={() => setShowInviteModal(true)}>+ Invite Company</button>
            </div>

            {/* Filters */}
            <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
              <input
                className="sad-field-input"
                style={{ flex: "1 1 220px", maxWidth: 320 }}
                placeholder="🔍 Search company or admin email…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <select className="sad-field-input" style={{ width: 130 }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Suspended</option>
              </select>
              <select className="sad-field-input" style={{ width: 130 }} value={planFilter} onChange={e => setPlanFilter(e.target.value)}>
                <option value="all">All Plans</option>
                <option value="standard">Standard</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>

            <div className="sad-table-wrap">
              <table className="sad-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Admin</th>
                    <th>Plan</th>
                    <th>Users</th>
                    <th>Last Login</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.length === 0 && (
                    <tr><td colSpan={8} className="sad-empty">No companies found. Adjust your filters or invite a new company.</td></tr>
                  )}
                  {tenants.map(t => (
                    <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => setDetailTenantId(t.id)}>
                      <td className="sad-company-cell">
                        <div className="sad-company-initial">{t.company_name?.[0]?.toUpperCase()}</div>
                        <span>{t.company_name}</span>
                      </td>
                      <td className="sad-email-cell" style={{ fontSize: 12 }}>
                        {t.admin_email || <span className="sad-muted">Pending invite</span>}
                      </td>
                      <td>
                        <span className="sad-plan-badge" style={{ background: `${planColor[t.plan]}22`, color: planColor[t.plan] }}>
                          {t.plan}
                        </span>
                      </td>
                      <td style={{ color: "#94a3b8" }}>{t.user_count || 0}</td>
                      <td className="sad-muted sad-small">{fmtDate(t.admin_last_login)}</td>
                      <td onClick={e => e.stopPropagation()}>
                        <button
                          className={`sad-toggle-btn ${t.is_active ? "sad-toggle-btn--active" : "sad-toggle-btn--inactive"}`}
                          onClick={() => toggleTenant(t.id, t.is_active)}
                        >
                          {t.is_active ? "● Active" : "● Suspended"}
                        </button>
                      </td>
                      <td className="sad-muted sad-small">{fmtDate(t.created_at)}</td>
                      <td onClick={e => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <TinyBtn onClick={() => handleImpersonate(t.id)}>👤 View As</TinyBtn>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="sad-pagination">
                <button disabled={tenantsPage === 0} onClick={() => setTenantsPage(p => p - 1)} className="sad-page-btn">← Prev</button>
                <span>Page {tenantsPage + 1} of {totalPages}</span>
                <button disabled={tenantsPage + 1 >= totalPages} onClick={() => setTenantsPage(p => p + 1)} className="sad-page-btn">Next →</button>
              </div>
            )}
          </section>
        )}

        {/* ─── AUDIT LOGS TAB ─── */}
        {tab === "logs" && (
          <section className="sad-section">
            <div className="sad-section-header">
              <div>
                <h2 className="sad-section-title">Audit Logs</h2>
                <p className="sad-section-sub">{logTotal} total events</p>
              </div>
              <button className="sad-invite-btn" onClick={fetchLogs}>↻ Refresh</button>
            </div>

            {/* Filters */}
            <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
              <select className="sad-field-input" style={{ width: 180 }} value={logAction} onChange={e => setLogAction(e.target.value)}>
                <option value="">All Actions</option>
                {["login","login_failed","logout","invite_sent","invite_redeemed","invite_revoked","tenant_activated","tenant_deactivated","tenant_deleted","password_changed","impersonation_started","settings_updated"].map(a => (
                  <option key={a} value={a}>{a.replace(/_/g, " ")}</option>
                ))}
              </select>
              <input className="sad-field-input" style={{ width: 200 }} placeholder="Filter by email…" value={logActor} onChange={e => setLogActor(e.target.value)} />
              <input className="sad-field-input" type="date" style={{ width: 140 }} value={logFrom} onChange={e => setLogFrom(e.target.value)} />
              <input className="sad-field-input" type="date" style={{ width: 140 }} value={logTo}   onChange={e => setLogTo(e.target.value)} />
            </div>

            <div className="sad-logs-list">
              {logs.length === 0 && <div className="sad-empty">No log entries match your filters.</div>}
              {logs.map(log => (
                <div key={log.id} className="sad-log-row">
                  <span className="sad-log-icon">{LOG_ICONS[log.action] || "📌"}</span>
                  <div className="sad-log-body">
                    <div className="sad-log-action">{log.action.replace(/_/g, " ")}</div>
                    <div className="sad-log-meta">
                      {log.user_email}{log.full_name ? ` (${log.full_name})` : ""}
                      {log.ip_address ? ` · ${log.ip_address}` : ""}
                    </div>
                    {log.metadata && Object.keys(log.metadata).length > 0 && (
                      <div className="sad-log-detail">{JSON.stringify(log.metadata)}</div>
                    )}
                  </div>
                  <div className="sad-log-time">{fmtTime(log.created_at)}</div>
                </div>
              ))}
            </div>

            {logTotalPages > 1 && (
              <div className="sad-pagination">
                <button disabled={logPage === 0} onClick={() => setLogPage(p => p - 1)} className="sad-page-btn">← Prev</button>
                <span>Page {logPage + 1} of {logTotalPages}</span>
                <button disabled={logPage + 1 >= logTotalPages} onClick={() => setLogPage(p => p + 1)} className="sad-page-btn">Next →</button>
              </div>
            )}
          </section>
        )}

        {/* ─── SETTINGS TAB ─── */}
        {tab === "settings" && (
          <section className="sad-section">
            <div className="sad-section-header">
              <div>
                <h2 className="sad-section-title">Platform Settings</h2>
                <p className="sad-section-sub">Global configuration for all tenants</p>
              </div>
            </div>
            {settingsMsg && <div style={{ marginBottom: 12, color: settingsMsg.startsWith("✅") ? "#22c55e" : "#ef4444", fontSize: 13 }}>{settingsMsg}</div>}

            <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 560 }}>
              {/* Password policy */}
              <div className="sad-settings-card">
                <div className="sad-settings-card-title">🔑 Password Policy</div>
                <PasswordPolicyEditor
                  value={settings.password_policy || { minLength: 12, requireUppercase: true, requireNumber: true }}
                  onSave={(v) => saveSetting("password_policy", v)}
                  saving={settingsSaving}
                />
              </div>

              {/* Session timeout */}
              <div className="sad-settings-card">
                <div className="sad-settings-card-title">⏱ Session Timeout</div>
                <SessionTimeoutEditor
                  value={settings.session_timeout_hours ?? 24}
                  onSave={(v) => saveSetting("session_timeout_hours", v)}
                  saving={settingsSaving}
                />
              </div>

              {/* Product name */}
              <div className="sad-settings-card">
                <div className="sad-settings-card-title">🏷 Product Name</div>
                <ProductNameEditor
                  value={settings.product_name ?? "FlowForge"}
                  onSave={(v) => saveSetting("product_name", v)}
                  saving={settingsSaving}
                />
              </div>
            </div>
          </section>
        )}

        {tab === "home" && (
          <div style={{ padding: 24 }}>
            <HomeManagement homeHero={siteSettings?.home_hero} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "services" && (
          <div style={{ padding: 24 }}>
            <ServicesManagement servicesInfo={siteSettings?.services_info} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "case_studies" && (
          <div style={{ padding: 24 }}>
            <CaseStudiesManagement caseStudies={siteSettings?.case_studies} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "courses" && (
          <div style={{ padding: 24 }}>
            <CoursesManagement coursesInfo={siteSettings?.courses_info} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "theme" && (
          <div style={{ padding: 24 }}>
            <ThemeSettings theme={siteSettings?.theme} siteSettings={siteSettings} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "seo" && (
          <div style={{ padding: 24 }}>
            <SeoManagement siteSettings={siteSettings} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "contact" && (
          <div style={{ padding: 24 }}>
            <ContactManagement contactInfo={siteSettings?.contact_info} authHeader={authHeader} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "csr" && (
          <div style={{ padding: 24 }}>
            <CsrManagement csrInfo={siteSettings?.csr_info} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}

        {tab === "knowledge_hub" && (
          <div style={{ padding: 24 }}>
            <KnowledgeHubManagement authHeader={authHeader} />
          </div>
        )}

        {tab === "about" && (
          <div style={{ padding: 24 }}>
            <AboutUsManagement aboutUs={siteSettings?.about_us} onSave={handleSaveSiteSettings} publishing={publishing} />
          </div>
        )}
      </main>

      {/* ─── Invite Modal ─── */}
      {showInviteModal && (
        <div className="sad-modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="sad-modal" onClick={e => e.stopPropagation()}>
            <div className="sad-modal-header">
              <h3>🏢 Invite New Company</h3>
              <button className="sad-modal-close" onClick={() => setShowInviteModal(false)}>✕</button>
            </div>
            <form onSubmit={handleInvite} className="sad-modal-form">
              {inviteMsg && <div className="sa-error-box"><span>⚠️</span> {inviteMsg}</div>}
              <div className="sad-field">
                <label className="sad-field-label">Company Name</label>
                <input className="sad-field-input" placeholder="Acme Corp"
                  value={inviteForm.companyName}
                  onChange={e => setInviteForm(f => ({ ...f, companyName: e.target.value }))} required />
              </div>
              <div className="sad-field">
                <label className="sad-field-label">Admin Email</label>
                <input className="sad-field-input" type="email" placeholder="admin@acmecorp.com"
                  value={inviteForm.adminEmail}
                  onChange={e => setInviteForm(f => ({ ...f, adminEmail: e.target.value }))} required />
              </div>
              <div className="sad-field">
                <label className="sad-field-label">Plan</label>
                <select className="sad-field-input" value={inviteForm.plan}
                  onChange={e => setInviteForm(f => ({ ...f, plan: e.target.value }))}>
                  <option value="standard">Standard</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
              <p className="sad-modal-note">
                An invite email will be sent to the admin. Activate the tenant after payment is confirmed.
              </p>
              <div className="sad-modal-footer">
                <button type="button" className="sad-modal-cancel" onClick={() => setShowInviteModal(false)}>Cancel</button>
                <button type="submit" className="sad-modal-submit" disabled={inviting}>
                  {inviting ? "Sending…" : "✉️ Send Invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Invite Success Modal ─── */}
      {createdInvite && (
        <div className="sad-modal-overlay" onClick={() => setCreatedInvite(null)}>
          <div className="sad-modal" onClick={e => e.stopPropagation()}>
            <div className="sad-modal-header">
              <h3>🎉 Company Created!</h3>
              <button className="sad-modal-close" onClick={() => setCreatedInvite(null)}>✕</button>
            </div>
            <div className="sad-modal-form">
              <p className="sad-modal-note">
                <strong>{createdInvite.company}</strong> has been created.
                {createdInvite.emailSent ? " Invite email sent to " : " Invite link for "}
                <strong>{createdInvite.email}</strong>:
              </p>
              {!createdInvite.emailSent && createdInvite.reason && (
                <div style={{ fontSize: 11, color: "#f59e0b", background: "rgba(245,158,11,0.1)", padding: "8px 12px", borderRadius: 6, marginBottom: 12 }}>
                  ℹ️ SMTP: {createdInvite.reason}
                </div>
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <input className="sad-field-input" readOnly value={createdInvite.url} style={{ fontSize: 12, fontFamily: "monospace", flex: 1 }} />
                <button className="sad-invite-btn" style={{ padding: "8px 14px", fontSize: 12 }}
                  onClick={() => { navigator.clipboard.writeText(createdInvite.url); showToast("📋 Copied!"); }}>
                  Copy
                </button>
              </div>
              <div className="sad-modal-footer" style={{ marginTop: 16 }}>
                <button className="sad-modal-submit" onClick={() => setCreatedInvite(null)}>Done</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Settings sub-editors ─────────────────────────────────────────────────────

function PasswordPolicyEditor({ value, onSave, saving }) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <label style={{ color: "#94a3b8", fontSize: 13, width: 180 }}>Min password length</label>
        <input type="number" min={8} max={32}
          className="sad-field-input" style={{ width: 80 }}
          value={local.minLength || 12}
          onChange={e => setLocal(p => ({ ...p, minLength: parseInt(e.target.value) }))} />
      </div>
      <ToggleRow label="Require uppercase letter"
        checked={!!local.requireUppercase}
        onChange={v => setLocal(p => ({ ...p, requireUppercase: v }))} />
      <ToggleRow label="Require number"
        checked={!!local.requireNumber}
        onChange={v => setLocal(p => ({ ...p, requireNumber: v }))} />
      <button className="sad-invite-btn" style={{ alignSelf: "flex-start", fontSize: 12, padding: "7px 16px" }}
        disabled={saving} onClick={() => onSave(local)}>
        {saving ? "Saving…" : "Save Policy"}
      </button>
    </div>
  );
}

function SessionTimeoutEditor({ value, onSave, saving }) {
  const [hours, setHours] = useState(value);
  useEffect(() => setHours(value), [value]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <input type="number" min={1} max={720}
        className="sad-field-input" style={{ width: 90 }}
        value={hours} onChange={e => setHours(parseInt(e.target.value))} />
      <span style={{ color: "#64748b", fontSize: 13 }}>hours</span>
      <button className="sad-invite-btn" style={{ fontSize: 12, padding: "7px 16px" }}
        disabled={saving} onClick={() => onSave(hours)}>
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

function ProductNameEditor({ value, onSave, saving }) {
  const [name, setName] = useState(value);
  useEffect(() => setName(value), [value]);
  return (
    <div style={{ display: "flex", gap: 10 }}>
      <input className="sad-field-input" style={{ flex: 1 }}
        value={name} onChange={e => setName(e.target.value)} placeholder="FlowForge" />
      <button className="sad-invite-btn" style={{ fontSize: 12, padding: "7px 16px" }}
        disabled={saving} onClick={() => onSave(name)}>
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
      <div
        onClick={() => onChange(!checked)}
        style={{
          width: 40, height: 22, borderRadius: 11, position: "relative",
          background: checked ? "#6366f1" : "#334155", transition: "background 0.2s", flexShrink: 0,
        }}
      >
        <div style={{
          position: "absolute", top: 3, left: checked ? 20 : 3, width: 16, height: 16,
          borderRadius: "50%", background: "#fff", transition: "left 0.2s",
        }} />
      </div>
      <span style={{ color: "#94a3b8", fontSize: 13 }}>{label}</span>
    </label>
  );
}
