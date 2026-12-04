import React, { useState, useCallback, useEffect, useRef } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import WorkflowCanvas from "./components/WorkflowCanvas";
import HelpPanel from "./components/HelpPanel";
import { ToastContainer, toast } from "./components/ToastNotification";
import { useAuth } from "./context/AuthContext";
import SuperAdminLogin from "./pages/SuperAdminLogin";
import SuperAdminDashboard from "./pages/SuperAdminDashboard";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import UserLogin from "./pages/UserLogin";
import UserProfile from "./pages/UserProfile";
import InviteRedeem from "./pages/InviteRedeem";
import ForcePasswordReset from "./pages/ForcePasswordReset";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import PublicLandingPage from "./pages/PublicLandingPage";
import UnifiedLogin from "./pages/UnifiedLogin";
import { PrivacyPolicyPage, TermsPage } from "./pages/PrivacyTermsPages";
import "./App.css";

// ─── Session ID ────────────────────────────────────────────────────────────────
function getOrCreateSessionId() {
  let sid = localStorage.getItem("flowforge_session_id");
  if (!sid) {
    sid = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("flowforge_session_id", sid);
  }
  return sid;
}


const API = process.env.REACT_APP_API_URL || "/api";

// ─── Platform Credential Card ─────────────────────────────────────────────────
// Extracted as a proper component so React hooks are called at the top level,
// not inside a .map() callback (which would violate the Rules of Hooks).
function PlatformCredCard({ platform, credentials, setCredentials, API, toast }) {
  const initFields = () => Object.fromEntries((platform.fields || []).map(f => [f.key, ""]));
  const [expanded, setExpanded] = useState(false);
  const [fieldVals, setFieldVals] = useState(initFields);
  const [credName, setCredName] = useState(platform.label);
  const [showSecrets, setShowSecrets] = useState({});

  const existingCred = credentials.find(c => c.type === platform.credType);

  const handleSave = async () => {
    try {
      const data = Object.fromEntries(
        Object.entries(fieldVals).filter(([, v]) => v && v.trim())
      );
      if (!Object.keys(data).length) { toast("error", "Please fill in at least one field"); return; }
      const res = await fetch(`${API}/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: credName || platform.label, type: platform.credType, data }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      const list = await fetch(`${API}/credentials`).then(r => r.json());
      setCredentials(list);
      setExpanded(false);
      toast("success", `${platform.label} credential saved!`);
    } catch (err) {
      toast("error", "Failed to save", err.message);
    }
  };

  const handleDelete = async () => {
    if (!existingCred) return;
    await fetch(`${API}/credentials/${existingCred.id}`, { method: "DELETE" });
    const list = await fetch(`${API}/credentials`).then(r => r.json());
    setCredentials(list);
    toast("info", `${platform.label} credential removed`);
  };

  return (
    <div style={{ marginBottom: 8, background: "var(--bg-tertiary)", borderRadius: 8, border: `1px solid ${existingCred ? "rgba(34,197,94,0.3)" : "var(--border-subtle)"}`, overflow: "hidden" }}>
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", cursor: "pointer" }} onClick={() => setExpanded(e => !e)}>
        <div style={{ width: 28, height: 28, borderRadius: 6, background: platform.color, display: "flex", alignItems: "center", justifyContent: "center", color: "white", flexShrink: 0 }}>
          {platform.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{platform.label}</div>
          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>{existingCred ? `Saved as "${existingCred.name}"` : "Credentials not configured"}</div>
        </div>
        {existingCred
          ? <span style={{ fontSize: 10, background: "rgba(34,197,94,0.12)", color: "#22c55e", borderRadius: 4, padding: "2px 7px", fontWeight: 500 }}>✓ Saved</span>
          : <span style={{ fontSize: 10, color: "var(--text-muted)" }}>Setup needed</span>
        }
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{expanded ? "▲" : "▼"}</span>
      </div>

      {/* Expanded body */}
      {expanded && (
        <div style={{ padding: "0 12px 12px", borderTop: "1px solid var(--border-subtle)" }}>
          {/* Instructions */}
          <div style={{ marginTop: 10, marginBottom: 10, background: "rgba(255,255,255,0.03)", borderRadius: 6, padding: "8px 10px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>📋 HOW TO GET YOUR KEYS</span>
              <a href={platform.consoleUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 10, color: "var(--accent)", textDecoration: "none", fontWeight: 400 }}>
                Open {platform.consoleName} ↗
              </a>
            </div>
            <ol style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: "var(--text-muted)", lineHeight: 2 }}>
              {platform.instructions.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </div>

          {/* Credential name */}
          <div style={{ marginBottom: 6 }}>
            <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 3 }}>CREDENTIAL NAME</div>
            <input className="form-input" style={{ fontSize: 12 }} placeholder="e.g. My WhatsApp Bot" value={credName} onChange={e => setCredName(e.target.value)} />
          </div>

          {/* Individual labeled fields */}
          {(platform.fields || []).map(f => (
            <div key={f.key} style={{ marginBottom: 6 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 3, display: "flex", justifyContent: "space-between" }}>
                <span>{f.label.toUpperCase()}</span>
                {f.secret && (
                  <span style={{ cursor: "pointer", color: "var(--accent)", fontWeight: 400 }}
                    onClick={() => setShowSecrets(s => ({ ...s, [f.key]: !s[f.key] }))}>
                    {showSecrets[f.key] ? "Hide" : "Show"}
                  </span>
                )}
              </div>
              <input
                className="form-input"
                style={{ fontSize: 12, fontFamily: f.secret ? "monospace" : "inherit" }}
                type={f.secret && !showSecrets[f.key] ? "password" : "text"}
                placeholder={f.placeholder}
                value={fieldVals[f.key] || ""}
                onChange={e => setFieldVals(v => ({ ...v, [f.key]: e.target.value }))}
              />
            </div>
          ))}

          <button className="btn btn-primary" style={{ justifyContent: "center", fontSize: 12, padding: "7px 12px", background: platform.color, border: "none", marginTop: 4, width: "100%" }}
            onClick={handleSave}>
            💾 Save {platform.label} Credential
          </button>

          {existingCred && (
            <button className="btn" style={{ justifyContent: "center", fontSize: 11, padding: "5px 12px", marginTop: 4, width: "100%", color: "var(--text-muted)", background: "transparent", border: "1px solid var(--border-subtle)" }}
              onClick={handleDelete}>
              🗑 Remove Saved Credential
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Save Template Modal ─────────────────────────────────────────────────────
function SaveTemplateModal({ open, onClose, onSave }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setIsPublic(false);
      setSaving(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (!name.trim()) return toast("warning", "Template name is required");
    setSaving(true);
    await onSave({ name: name.trim(), description: description.trim(), isPublic });
    setSaving(false);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>📋 Save as Template</h3>
          <button className="btn btn-ghost" onClick={onClose} style={{ fontSize: 16, padding: "2px 8px" }}>✕</button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <div className="form-label">Template Name</div>
            <input
              className="form-input"
              placeholder="My Workflow Template"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-group">
            <div className="form-label">Description</div>
            <textarea
              className="form-input form-textarea"
              placeholder="Brief description of what this template does"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="form-group">
            <div className="form-label">Visibility</div>
            <div className="toggle-row">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  style={{ accentColor: "var(--color-primary)" }}
                />
                <span>Make this template public for everyone to use</span>
              </label>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
              {isPublic
                ? "🌍 Public — visible to all users in the Templates tab"
                : "🔒 Private — only visible to you"
              }
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "💾 Save Template"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Icon Nav Items ──────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { id: "workflows",   icon: "⚡", label: "Workflows" },
  { id: "templates",   icon: "📋", label: "Templates" },
  { id: "executions",  icon: "🕐", label: "Executions" },
  { id: "credentials", icon: "🔑", label: "Credentials" },
];

// ─── Execution Card ──────────────────────────────────────────────────────────
function ExecutionCard({ exec }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="execution-card">
      <div className="execution-card-header" onClick={() => setExpanded((p) => !p)}>
        <span className={`badge ${exec.status}`}>{exec.status}</span>
        <span className="execution-meta">
          {exec.trigger} · {new Date(exec.created_at).toLocaleTimeString()}
        </span>
        <span style={{ color: "var(--text-muted)", fontSize: 12 }}>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <div className="execution-card-body">
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {new Date(exec.created_at).toLocaleString()}
          </div>
          {exec.error && <div className="exec-error">❌ {exec.error}</div>}
          {exec.results?.length > 0 && (
            <pre className="exec-pre">{JSON.stringify(exec.results, null, 2)}</pre>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main App Router ─────────────────────────────────────────────────────────
export default function App() {
  const { loading, isUser, isSuperAdmin, isAdmin } = useAuth();
  if (loading) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;
  return (
    <Routes>
      {/* Public Corporate Website */}
      <Route path="/" element={<PublicLandingPage />} />

      {/* Legal pages */}
      <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsPage />} />

      {/* Secret Super Admin Route */}
      <Route path="/super-admin" element={isSuperAdmin ? <SuperAdminDashboard /> : <SuperAdminLogin />} />

      {/* Unified Sign In Page (User & Admin tabs only) */}
      <Route path="/login" element={<UnifiedLogin />} />
      <Route path="/admin/login" element={<UnifiedLogin />} />
      <Route path="/user/login" element={<UnifiedLogin />} />

      {/* Admin Dashboard */}
      <Route path="/admin/dashboard" element={isAdmin ? <AdminDashboard /> : <Navigate to="/login" replace />} />

      {/* User Profile */}
      <Route path="/user/profile" element={isUser ? <UserProfile /> : <Navigate to="/login" replace />} />

      {/* Invite redemption */}
      <Route path="/invite/:token" element={<InviteRedeem />} />

      {/* Security flows — always public */}
      <Route path="/set-password" element={<ForcePasswordReset />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />

      {/* Main workflow app — accessible to all authenticated users + admins */}
      <Route path="/app" element={isUser ? <WorkflowApp /> : <Navigate to="/login" replace />} />
      <Route path="/app/*" element={isUser ? <WorkflowApp /> : <Navigate to="/login" replace />} />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// ─── User Avatar Menu (used inside WorkflowApp toolbar) ───────────────────────
function UserMenu({ user, logout, navigate }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);

  React.useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  if (!user) return null;
  const initials = (user.full_name || user.email || "U").slice(0, 2).toUpperCase();
  const isUserRole = user.role === "user";

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(v => !v)}
        title={user.email}
        style={{
          width: 32, height: 32, borderRadius: "50%", border: "2px solid rgba(99,102,241,0.4)",
          background: "linear-gradient(135deg,#6366f1,#8b5cf6)",
          color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          transition: "border-color 0.2s",
        }}
      >{initials}</button>

      {open && (
        <div style={{
          position: "absolute", top: 42, right: 0, zIndex: 9999,
          background: "#111522", border: "1px solid #1e293b", borderRadius: 12,
          boxShadow: "0 8px 32px rgba(0,0,0,0.6)", minWidth: 210, overflow: "hidden",
          animation: "fadeSlideDown 0.15s ease",
        }}>
          {/* User info */}
          <div style={{ padding: "14px 16px", borderBottom: "1px solid #1e293b" }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: "#e2e8f0", marginBottom: 2 }}>
              {user.full_name || "No name set"}
            </div>
            <div style={{ fontSize: 11, color: "#64748b" }}>{user.email}</div>
            <div style={{
              display: "inline-block", marginTop: 6, fontSize: 10, fontWeight: 700,
              padding: "2px 8px", borderRadius: 20,
              background: "rgba(99,102,241,0.15)", color: "#a5b4fc",
              textTransform: "uppercase",
            }}>{user.role}</div>
          </div>

          {/* Menu items */}
          <div style={{ padding: "6px 0" }}>
            {isUserRole && (
              <MenuLink
                icon="👤"
                label="My Profile"
                onClick={() => { setOpen(false); navigate("/user/profile"); }}
              />
            )}
            <MenuLink
              icon="⚡"
              label="Workflow Builder"
              onClick={() => { setOpen(false); navigate("/app"); }}
            />
            <div style={{ borderTop: "1px solid #1e293b", margin: "6px 0" }} />
            <MenuLink
              icon="⏻"
              label="Sign Out"
              danger
              onClick={() => { setOpen(false); logout(); }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({ icon, label, onClick, danger }) {
  const [hovered, setHovered] = React.useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: "100%", padding: "9px 16px", background: hovered ? "#1e293b" : "transparent",
        border: "none", cursor: "pointer", textAlign: "left",
        display: "flex", alignItems: "center", gap: 10,
        color: danger ? "#ef4444" : "#e2e8f0", fontSize: 13, transition: "background 0.15s",
      }}
    >
      <span style={{ fontSize: 15 }}>{icon}</span>
      {label}
    </button>
  );
}

// ─── Workflow App (existing app, now behind auth) ─────────────────────────────
function WorkflowApp() {
  const { authHeader, user, logout } = useAuth();
  const navigate = useNavigate();
  const [workflows, setWorkflows]           = useState([]);
  const [activeWorkflow, setActiveWorkflow] = useState(null);
  const [executions, setExecutions]         = useState([]);
  const [credentials, setCredentials]       = useState([]);
  const [templates, setTemplates]           = useState([]);
  const [activeTab, setActiveTab]           = useState("workflows");
  const [helpOpen, setHelpOpen]             = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [running, setRunning]               = useState(false);
  const [workflowName, setWorkflowName]     = useState("");
  const [credForm, setCredForm]             = useState({ name: "", type: "", data: "{}" });
  const [savedTemplates, setSavedTemplates] = useState([]);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [googleAuth, setGoogleAuth]         = useState({ connected: false, email: null, name: null, checking: true });
  const [linkedinAuth, setLinkedinAuth]     = useState({ connected: false, email: null, name: null, personUrn: null, checking: true });
  const [facebookAuth, setFacebookAuth]     = useState({ connected: false, name: null, pages: [], checking: true });
  // BYOA: tracks whether each provider's app credentials are saved in DB
  const [appConfig, setAppConfig]           = useState({
    google:   { configured: false, checking: true, saving: false, showForm: false },
    linkedin: { configured: false, checking: true, saving: false, showForm: false },
    facebook: { configured: false, checking: true, saving: false, showForm: false },
  });
  // Form values for entering Client ID + Secret (never persisted in React state long-term)
  const [appForm, setAppForm]               = useState({
    google:   { clientId: "", clientSecret: "" },
    linkedin: { clientId: "", clientSecret: "" },
    facebook: { clientId: "", clientSecret: "" },
  });
  const sessionId = useRef(getOrCreateSessionId());
  const nameInputRef = useRef(null);
  const pollRef      = useRef(null);

  // ── Check all OAuth statuses at once ──
  const checkAllAuth = useCallback(async () => {
    try {
      const res = await fetch(`${API}/auth/status?sessionId=${sessionId.current}`);
      if (res.ok) {
        const data = await res.json();
        setGoogleAuth({ ...(data.google || {}), checking: false });
        setLinkedinAuth({ ...(data.linkedin || {}), checking: false });
        setFacebookAuth({ ...(data.facebook || {}), checking: false });
      } else {
        setGoogleAuth(prev => ({ ...prev, checking: false }));
        setLinkedinAuth(prev => ({ ...prev, checking: false }));
        setFacebookAuth(prev => ({ ...prev, checking: false }));
      }
    } catch {
      setGoogleAuth(prev => ({ ...prev, checking: false }));
      setLinkedinAuth(prev => ({ ...prev, checking: false }));
      setFacebookAuth(prev => ({ ...prev, checking: false }));
    }
  }, []);

  // ── Check which providers have app credentials saved (BYOA) ──
  const checkAppConfig = useCallback(async () => {
    const providers = ["google", "linkedin", "facebook"];
    const results = await Promise.allSettled(
      providers.map((p) =>
        fetch(`${API}/auth/app-creds/${p}?sessionId=${sessionId.current}`).then((r) => r.json())
      )
    );
    setAppConfig((prev) => {
      const next = { ...prev };
      providers.forEach((p, i) => {
        const ok = results[i].status === "fulfilled" ? results[i].value : {};
        next[p] = { ...next[p], configured: !!ok.configured, checking: false };
      });
      return next;
    });
  }, []);

  // ── Save app credentials (BYOA) for a provider ──
  const saveAppCreds = useCallback(async (provider) => {
    const { clientId, clientSecret } = appForm[provider];
    if (!clientId.trim() || !clientSecret.trim()) {
      toast("error", "Both Client ID and Client Secret are required");
      return;
    }
    setAppConfig((prev) => ({ ...prev, [provider]: { ...prev[provider], saving: true } }));
    try {
      const res = await fetch(`${API}/auth/app-creds/${provider}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessionId.current, clientId: clientId.trim(), clientSecret: clientSecret.trim() }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed");
      setAppConfig((prev) => ({ ...prev, [provider]: { configured: true, checking: false, saving: false, showForm: false } }));
      // Clear the form values from memory
      setAppForm((prev) => ({ ...prev, [provider]: { clientId: "", clientSecret: "" } }));
      toast("success", `${provider.charAt(0).toUpperCase() + provider.slice(1)} app configured!`, "Click \"Connect\" to link your account");
    } catch (err) {
      setAppConfig((prev) => ({ ...prev, [provider]: { ...prev[provider], saving: false } }));
      toast("error", "Failed to save credentials", err.message);
    }
  }, [appForm]);

  // ── Remove app credentials (BYOA) for a provider ──
  const removeAppCreds = useCallback(async (provider) => {
    try {
      await fetch(`${API}/auth/app-creds/${provider}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sessionId.current }),
      });
      setAppConfig((prev) => ({ ...prev, [provider]: { configured: false, checking: false, saving: false, showForm: false } }));
      if (provider === "google") setGoogleAuth({ connected: false, email: null, name: null, checking: false });
      if (provider === "linkedin") setLinkedinAuth({ connected: false, email: null, name: null, personUrn: null, checking: false });
      if (provider === "facebook") setFacebookAuth({ connected: false, name: null, pages: [], checking: false });
      toast("info", `${provider.charAt(0).toUpperCase() + provider.slice(1)} app credentials removed`);
    } catch (err) {
      toast("error", "Failed to remove credentials", err.message);
    }
  }, []);

  // kept for backward compat (used in useEffect deps)
  const checkGoogleAuth = checkAllAuth;

  // ── Handle OAuth callback params (Google, LinkedIn, Facebook) ──
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    let dirty = false;

    if (params.get("google_auth") === "success") {
      setGoogleAuth({ connected: true, email: params.get("email") || "", name: params.get("name") || "", checking: false });
      toast("success", "Google connected!", params.get("email") || "");
      dirty = true;
    } else if (params.get("google_auth") === "error") {
      toast("error", "Google auth failed", params.get("reason") || "Unknown error");
      dirty = true;
    }

    if (params.get("linkedin_auth") === "success") {
      setLinkedinAuth({ connected: true, email: params.get("email") || "", name: params.get("name") || "", personUrn: params.get("urn") || null, checking: false });
      toast("success", "LinkedIn connected!", params.get("name") || "");
      dirty = true;
    } else if (params.get("linkedin_auth") === "error") {
      toast("error", "LinkedIn auth failed", params.get("reason") || "Unknown error");
      dirty = true;
    }

    if (params.get("facebook_auth") === "success") {
      const pageCount = parseInt(params.get("pages") || "0", 10);
      setFacebookAuth({ connected: true, name: params.get("name") || "", pages: [], checking: false });
      toast("success", "Facebook connected!", `${params.get("name") || ""} · ${pageCount} page${pageCount !== 1 ? "s" : ""} found`);
      dirty = true;
    } else if (params.get("facebook_auth") === "error") {
      toast("error", "Facebook auth failed", params.get("reason") || "Unknown error");
      dirty = true;
    }

    if (dirty) window.history.replaceState({}, "", window.location.pathname);
  }, []);


  // ── Load Saved Templates ──
  const loadSavedTemplates = useCallback(async () => {
    try {
      const res = await fetch(`${API}/workflows/templates/saved`, { headers: authHeader() });
      const list = await res.json();
      setSavedTemplates(Array.isArray(list) ? list : []);
    } catch { /* ignore */ }
  }, [authHeader]);

  // ── Initial Load ──
  useEffect(() => {
    fetch(`${API}/workflows`, { headers: authHeader() }).then((r) => r.json()).then(setWorkflows).catch(console.error);
    fetch(`${API}/credentials`, { headers: authHeader() }).then((r) => r.json()).then(setCredentials).catch(console.error);
    fetch(`${API}/workflows/templates`).then((r) => r.json()).then(setTemplates).catch(console.error);
    loadSavedTemplates();
    checkGoogleAuth();
    checkAppConfig();
  }, [loadSavedTemplates, checkGoogleAuth, checkAppConfig]);

  // ── Sync name input with active workflow ──
  useEffect(() => {
    setWorkflowName(activeWorkflow?.name || "");
  }, [activeWorkflow?.id]);

  // ── Create Workflow ──
  const createWorkflow = useCallback(async () => {
    const res = await fetch(`${API}/workflows`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "New Workflow" }),
    });
    const wf = await res.json();
    setWorkflows((prev) => [wf, ...prev]);
    setActiveWorkflow(wf);
    setActiveTab("workflows");
    toast("success", "Workflow created", wf.name);
    setTimeout(() => nameInputRef.current?.select(), 100);
  }, []);

  // ── Select Workflow ──
  const selectWorkflow = useCallback(async (wf) => {
    setActiveTab("executions");
    try {
      const res = await fetch(`${API}/workflows/${wf.id}`);
      const full = await res.json();
      setActiveWorkflow(full);
      setWorkflowName(full.name);
      const execRes = await fetch(`${API}/workflows/${wf.id}/executions`);
      const list = await execRes.json();
      setExecutions(list);
    } catch { /* ignore */ }
  }, []);

  // ── Rename Workflow ──
  const renameWorkflow = useCallback(async (newName) => {
    if (!activeWorkflow || !newName.trim() || newName === activeWorkflow.name) return;
    try {
      const res = await fetch(`${API}/workflows/${activeWorkflow.id}/rename`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const updated = await res.json();
      setActiveWorkflow((prev) => ({ ...prev, name: updated.name }));
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? { ...w, name: updated.name } : w)));
      toast("success", "Renamed", updated.name);
    } catch {
      toast("error", "Rename failed", "Could not rename workflow");
    }
  }, [activeWorkflow]);

  // ── Duplicate Workflow ──
  const duplicateWorkflow = useCallback(async (id) => {
    try {
      const res = await fetch(`${API}/workflows/${id}/duplicate`, { method: "POST" });
      const wf = await res.json();
      setWorkflows((prev) => [wf, ...prev]);
      toast("info", "Duplicated", wf.name);
    } catch {
      toast("error", "Duplicate failed");
    }
  }, []);

  // ── Delete Workflow ──
  const deleteWorkflow = useCallback(async (id) => {
    if (!window.confirm("Delete this workflow?")) return;
    try {
      await fetch(`${API}/workflows/${id}`, { method: "DELETE" });
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      if (activeWorkflow?.id === id) {
        setActiveWorkflow(null);
        setExecutions([]);
      }
      toast("info", "Workflow deleted");
    } catch {
      toast("error", "Delete failed");
    }
  }, [activeWorkflow]);

  // ── Save Workflow Graph ──
  const saveWorkflow = useCallback(async (graph) => {
    if (!activeWorkflow) return;
    try {
      const res = await fetch(`${API}/workflows/${activeWorkflow.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph }),
      });
      const updated = await res.json();
      setActiveWorkflow(updated);
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      toast("success", "Saved", "Workflow saved successfully");
    } catch {
      toast("error", "Save failed", "Could not save workflow");
    }
  }, [activeWorkflow]);

  // ── Save Workflow as Template ──
  const saveWorkflowAsTemplate = useCallback(async ({ name, description, isPublic }) => {
    if (!activeWorkflow) return;
    try {
      const res = await fetch(`${API}/workflows/${activeWorkflow.id}/save-template`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, isPublic }),
      });
      if (!res.ok) throw new Error("Failed to save template");
      toast("success", "Template saved", isPublic ? "🌍 Public" : "🔒 Private");
      loadSavedTemplates();
    } catch (err) {
      toast("error", "Failed to save template", err.message);
    }
  }, [activeWorkflow, loadSavedTemplates]);

  // ── Delete Saved Template ──
  const deleteSavedTemplate = useCallback(async (id) => {
    if (!window.confirm("Delete this saved template?")) return;
    try {
      await fetch(`${API}/workflows/templates/saved/${id}`, { method: "DELETE" });
      setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
      toast("info", "Template deleted");
    } catch {
      toast("error", "Failed to delete template");
    }
  }, []);

  // ── Load Saved Template (from DB) ──
  const loadSavedTemplate = useCallback(async (templateId) => {
    try {
      const tpl = await fetch(`${API}/workflows/templates/saved/${templateId}`).then((r) => r.json());
      const res = await fetch(`${API}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tpl.name, graph: tpl.graph }),
      });
      const wf = await res.json();
      setWorkflows((prev) => [wf, ...prev]);
      setActiveWorkflow(wf);
      setWorkflowName(wf.name);
      setActiveTab("workflows");
      toast("success", "Template loaded!", tpl.name);
    } catch {
      toast("error", "Failed to load template");
    }
  }, []);

  // ── Load Template (built-in) ──
  const loadTemplate = useCallback(async (templateId) => {
    try {
      const tpl = await fetch(`${API}/workflows/templates/${templateId}`).then((r) => r.json());
      const res = await fetch(`${API}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tpl.name, graph: tpl.graph }),
      });
      const wf = await res.json();
      setWorkflows((prev) => [wf, ...prev]);
      setActiveWorkflow(wf);
      setWorkflowName(wf.name);
      setActiveTab("workflows");
      toast("success", "Template loaded!", tpl.name);
    } catch {
      toast("error", "Failed to load template");
    }
  }, []);

  // ── Run Workflow ──
  const runWorkflow = useCallback(async () => {
    if (!activeWorkflow || running) return;
    setRunning(true);
    try {
      const res = await fetch(`${API}/workflows/${activeWorkflow.id}/execute`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Session-Id": sessionId.current,
        },
      });
      const { executionId } = await res.json();
      toast("info", "Workflow started", `Execution ID: ${executionId.slice(0, 8)}…`);
      setActiveTab("executions");

      // Poll until done
      pollRef.current = setInterval(async () => {
        const list = await fetch(`${API}/workflows/${activeWorkflow.id}/executions`).then((r) => r.json());
        setExecutions(list);
        const exec = list.find((e) => e.id === executionId);
        if (exec && (exec.status === "success" || exec.status === "failed")) {
          clearInterval(pollRef.current);
          setRunning(false);
          if (exec.status === "success") toast("success", "Workflow completed ✅");
          else toast("error", "Workflow failed", exec.error || "Check execution log");
        }
      }, 1000);
    } catch (err) {
      setRunning(false);
      toast("error", "Run failed", err.message);
    }
  }, [activeWorkflow, running]);

  useEffect(() => () => clearInterval(pollRef.current), []);

  // ── Save Credential ──
  const saveCredential = useCallback(async () => {
    if (!credForm.name || !credForm.type) {
      toast("warning", "Fill in name and type");
      return;
    }
    let data;
    try { data = JSON.parse(credForm.data); } catch { data = { value: credForm.data }; }
    try {
      await fetch(`${API}/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: credForm.name, type: credForm.type, data }),
      });
      setCredForm({ name: "", type: "", data: "{}" });
      const list = await fetch(`${API}/credentials`).then((r) => r.json());
      setCredentials(list);
      toast("success", "Credential saved");
    } catch {
      toast("error", "Failed to save credential");
    }
  }, [credForm]);

  const deleteCredential = useCallback(async (id) => {
    await fetch(`${API}/credentials/${id}`, { method: "DELETE" });
    setCredentials((prev) => prev.filter((c) => c.id !== id));
    toast("info", "Credential deleted");
  }, []);

  const editCredential = useCallback(async (id) => {
    try {
      const res = await fetch(`${API}/credentials/${id}`);
      if (!res.ok) throw new Error("Failed to load");
      const cred = await res.json();
      setCredForm({ name: cred.name, type: cred.type, data: JSON.stringify(cred.data, null, 2) });
      toast("info", "Loaded credential for editing");
    } catch {
      toast("error", "Could not load credential");
    }
  }, []);

  // ─── Render Sidebar Panel Content ─────────────────────────────────────────
  const renderPanel = () => {
    switch (activeTab) {

      case "workflows":
        return (
          <>
            <div className="panel-header">
              <h3>Workflows</h3>
              <button className="btn btn-primary" style={{ padding: "5px 10px", fontSize: 12 }} onClick={createWorkflow}>
                + New
              </button>
            </div>
            <div className="panel-body">
              {workflows.length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", paddingTop: 24 }}>
                  No workflows yet.<br />Click <strong>+ New</strong> to create one.
                </div>
              ) : (
                <div className="workflow-list">
                  {workflows.map((wf) => (
                    <div
                      key={wf.id}
                      className={`workflow-item ${activeWorkflow?.id === wf.id ? "active" : ""}`}
                      onClick={() => selectWorkflow(wf)}
                    >
                      <span className="workflow-item-icon">⚡</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="workflow-item-name">{wf.name}</div>
                        <div className="workflow-item-meta">
                          {new Date(wf.updated_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="workflow-item-actions">
                        <button title="Duplicate" onClick={(e) => { e.stopPropagation(); duplicateWorkflow(wf.id); }}>⎘</button>
                        <button title="Delete" onClick={(e) => { e.stopPropagation(); deleteWorkflow(wf.id); }} style={{ color: "var(--color-error)" }}>🗑</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        );

      case "templates":
        const builtinTemplates = templates;
        const myTemplates = savedTemplates.filter((t) => !t.is_public);
        const publicTemplates = savedTemplates.filter((t) => t.is_public);
        return (
          <>
            <div className="panel-header">
              <h3>Templates</h3>
              <button className="btn btn-ghost" style={{ padding: "4px 8px", fontSize: 11 }} onClick={loadSavedTemplates}>
                ↻
              </button>
            </div>
            <div className="panel-body">
              {/* Built-in Templates */}
              <div className="template-section">
                <div className="template-section-title">Built-in Templates</div>
                {builtinTemplates.map((tpl) => (
                  <div key={tpl.id} className="template-card" onClick={() => loadTemplate(tpl.id)}>
                    <div className="template-card-name">
                      {tpl.id === "tpl_vuln_scanner" ? "🔐" : "🌐"} {tpl.name}
                      <span className="template-badge">Template</span>
                    </div>
                    <div className="template-card-desc">{tpl.description}</div>
                  </div>
                ))}
              </div>

              {/* Public Templates */}
              {publicTemplates.length > 0 && (
                <div className="template-section">
                  <div className="template-section-title">🌍 Community Templates</div>
                  {publicTemplates.map((tpl) => (
                    <div key={tpl.id} className="template-card" onClick={() => loadSavedTemplate(tpl.id)}>
                      <div className="template-card-name">
                        🌍 {tpl.name}
                        <span className="template-badge public">Public</span>
                      </div>
                      <div className="template-card-desc">{tpl.description || "No description"}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* My Private Templates */}
              {myTemplates.length > 0 && (
                <div className="template-section">
                  <div className="template-section-title">🔒 My Templates</div>
                  {myTemplates.map((tpl) => (
                    <div key={tpl.id} className="template-card">
                      <div onClick={() => loadSavedTemplate(tpl.id)}>
                        <div className="template-card-name">
                          🔒 {tpl.name}
                          <span className="template-badge private">Private</span>
                        </div>
                        <div className="template-card-desc">{tpl.description || "No description"}</div>
                      </div>
                      <button
                        className="btn btn-danger"
                        style={{ padding: "2px 6px", fontSize: 10, marginTop: 4 }}
                        onClick={(e) => { e.stopPropagation(); deleteSavedTemplate(tpl.id); }}
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {builtinTemplates.length === 0 && savedTemplates.length === 0 && (
                <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", paddingTop: 24 }}>
                  No templates available.
                </div>
              )}

              <div className="help-callout info" style={{ marginTop: 8 }}>
                💡 Click a template to create a new workflow from it. Configure node fields for your setup.
              </div>
            </div>
          </>
        );

      case "executions":
        return (
          <>
            <div className="panel-header">
              <h3>Executions</h3>
              {activeWorkflow && (
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: "4px 8px" }}
                  onClick={async () => {
                    const list = await fetch(`${API}/workflows/${activeWorkflow.id}/executions`).then((r) => r.json());
                    setExecutions(list);
                  }}
                >
                  ↻ Refresh
                </button>
              )}
            </div>
            <div className="panel-body">
              {!activeWorkflow ? (
                <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", paddingTop: 24 }}>
                  Select a workflow to see its execution history.
                </div>
              ) : executions.length === 0 ? (
                <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", paddingTop: 24 }}>
                  No executions yet.<br />Click <strong>▶ Run</strong> to test the workflow.
                </div>
              ) : (
                <div className="execution-list">
                  {executions.map((exec) => (
                    <ExecutionCard key={exec.id} exec={exec} />
                  ))}
                </div>
              )}
            </div>
          </>
        );

      case "credentials":
        return (
          <>
            <div className="panel-header">
              <h3>Credentials</h3>
            </div>
            <div className="panel-body">
              {/* ── BYOA OAuth Sections ── */}
              {[
                {
                  id: "google",
                  icon: (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  ),
                  label: "Google",
                  sublabel: "Drive, Sheets, Gmail, Calendar & Docs",
                  consoleUrl: "https://console.cloud.google.com/apis/credentials",
                  consoleName: "Google Cloud Console",
                  idLabel: "Client ID", secretLabel: "Client Secret",
                  idPlaceholder: "1234567890-abc...apps.googleusercontent.com",
                  secretPlaceholder: "GOCSPX-...",
                  steps: [
                    <span>Create an <strong>OAuth 2.0 Client ID</strong> (Web application type)</span>,
                    <span>Add Authorized redirect URI: <code style={{fontSize:10,background:"var(--bg-tertiary)",padding:"1px 4px",borderRadius:3,wordBreak:"break-word",whiteSpace:"pre-wrap"}}>http://localhost:3001/api/auth/google/callback</code></span>,
                    <span>Enable <strong>Gmail API</strong>, <strong>Drive API</strong>, <strong>Sheets API</strong> in Library</span>,
                    <span>Go to <strong>OAuth consent screen &rarr; Test users</strong> and add your email</span>,
                  ],
                  connectColor: "#4285F4",
                  connectHref: `${API}/auth/google?sessionId=${sessionId.current}`,
                  authState: googleAuth,
                  connectedLabel: googleAuth.email || googleAuth.name,
                  onDisconnect: async () => {
                    await fetch(`${API}/auth/google/disconnect`, { method: "POST", headers: { "Content-Type": "application/json", "X-Session-Id": sessionId.current }, body: JSON.stringify({ sessionId: sessionId.current }) });
                    setGoogleAuth({ connected: false, email: null, name: null, checking: false });
                    toast("info", "Google disconnected");
                  },
                },
                {
                  id: "linkedin",
                  icon: <span style={{fontWeight:800,fontSize:13}}>in</span>,
                  label: "LinkedIn",
                  sublabel: "Post updates, articles & share on LinkedIn",
                  consoleUrl: "https://www.linkedin.com/developers/apps/new",
                  consoleName: "LinkedIn Developer Portal",
                  idLabel: "Client ID", secretLabel: "Client Secret",
                  idPlaceholder: "77abc123def456...",
                  secretPlaceholder: "abc123XYZ...",
                  steps: [
                    <span>Create a new app, then open the <strong>Auth</strong> tab</span>,
                    <span>Add redirect URL: <code style={{fontSize:10,background:"var(--bg-tertiary)",padding:"1px 4px",borderRadius:3,wordBreak:"break-word",whiteSpace:"pre-wrap"}}>http://localhost:3001/api/auth/linkedin/callback</code></span>,
                    <span>Under <strong>Products</strong>, request <em>Sign In with LinkedIn</em> + <em>Share on LinkedIn</em></span>,
                  ],
                  connectColor: "#0a66c2",
                  connectHref: `${API}/auth/linkedin?sessionId=${sessionId.current}`,
                  authState: linkedinAuth,
                  connectedLabel: linkedinAuth.name || linkedinAuth.email,
                  onDisconnect: async () => {
                    await fetch(`${API}/auth/linkedin/disconnect`, { method: "POST", headers: { "Content-Type": "application/json", "X-Session-Id": sessionId.current }, body: JSON.stringify({ sessionId: sessionId.current }) });
                    setLinkedinAuth({ connected: false, email: null, name: null, personUrn: null, checking: false });
                    toast("info", "LinkedIn disconnected");
                  },
                },
                {
                  id: "facebook",
                  icon: <span style={{fontWeight:800,fontSize:14}}>f</span>,
                  label: "Facebook & Instagram",
                  sublabel: "Manage Pages & Instagram Professional accounts",
                  consoleUrl: "https://developers.facebook.com/apps/",
                  consoleName: "Facebook Developer Portal",
                  idLabel: "App ID", secretLabel: "App Secret",
                  idPlaceholder: "1234567890123456",
                  secretPlaceholder: "abc123def456...",
                  steps: [
                    <span>Create a <strong>Business</strong> type app, add the <em>Facebook Login</em> product</span>,
                    <span>Add redirect URI: <code style={{fontSize:10,background:"var(--bg-tertiary)",padding:"1px 4px",borderRadius:3,wordBreak:"break-word",whiteSpace:"pre-wrap"}}>http://localhost:3001/api/auth/facebook/callback</code></span>,
                    <span>Also add <em>Instagram Basic Display</em> + <em>Instagram Content Publish</em> products</span>,
                  ],
                  connectColor: "#1877F2",
                  connectHref: `${API}/auth/facebook?sessionId=${sessionId.current}`,
                  authState: facebookAuth,
                  connectedLabel: facebookAuth.name ? `${facebookAuth.name}${facebookAuth.pages?.length ? ` · ${facebookAuth.pages.length} page${facebookAuth.pages.length !== 1 ? "s" : ""}` : ""}` : null,
                  onDisconnect: async () => {
                    await fetch(`${API}/auth/facebook/disconnect`, { method: "POST", headers: { "Content-Type": "application/json", "X-Session-Id": sessionId.current }, body: JSON.stringify({ sessionId: sessionId.current }) });
                    setFacebookAuth({ connected: false, name: null, pages: [], checking: false });
                    toast("info", "Facebook disconnected");
                  },
                },
              ].map((provider, idx) => {
                const cfg = appConfig[provider.id];
                const form = appForm[provider.id];
                const showSetupForm = cfg.showForm || (!cfg.configured && !cfg.checking);
                const accentColor = idx === 0 ? "#4285F4" : idx === 1 ? "#0a66c2" : "#1877F2";
                return (
                  <div key={provider.id} className="google-auth-section" style={{ marginTop: idx > 0 ? 8 : 0 }}>
                    {/* Header row */}
                    <div className="google-auth-header">
                      <span style={{
                        fontSize: 14, width: 28, height: 28, borderRadius: "50%",
                        background: `${accentColor}18`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontWeight: 700, flexShrink: 0, color: accentColor,
                      }}>
                        {provider.icon}
                      </span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          {provider.label}
                          {cfg.checking
                            ? <span style={{fontSize:10,color:"var(--text-muted)",fontWeight:400}}>checking…</span>
                            : cfg.configured && provider.authState.connected
                            ? <span style={{fontSize:10,background:"rgba(34,197,94,0.12)",color:"#22c55e",borderRadius:4,padding:"1px 6px",fontWeight:500}}>Connected</span>
                            : cfg.configured
                            ? <span style={{fontSize:10,background:"rgba(251,191,36,0.15)",color:"#f59e0b",borderRadius:4,padding:"1px 6px",fontWeight:500}}>App ready · step 2</span>
                            : <span style={{fontSize:10,background:"rgba(148,163,184,0.1)",color:"var(--text-muted)",borderRadius:4,padding:"1px 6px",fontWeight:400}}>Setup needed</span>
                          }
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{provider.sublabel}</div>
                      </div>
                      {cfg.configured && !cfg.checking && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: "2px 7px", fontSize: 10, opacity: 0.6 }}
                          title="Reconfigure app credentials"
                          onClick={() => setAppConfig(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], showForm: !prev[provider.id].showForm } }))}
                        >
                          ⚙ {cfg.showForm ? "Hide" : "Reconfigure"}
                        </button>
                      )}
                    </div>

                    {/* Step 1 — App credential form */}
                    {showSetupForm && (
                      <div style={{ marginTop: 10, background: "var(--bg-tertiary)", borderRadius: 8, padding: "12px", border: "1px solid var(--border-subtle)" }}>
                        <div style={{ marginBottom: 10 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>
                            Step 1 · Create your developer app
                            <a href={provider.consoleUrl} target="_blank" rel="noopener noreferrer"
                               style={{ marginLeft: 6, fontSize: 10, color: "var(--accent)", textDecoration: "none" }}>
                              Open {provider.consoleName} ↗
                            </a>
                          </div>
                          <ol style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: "var(--text-muted)", lineHeight: 1.9 }}>
                            {provider.steps.map((step, i) => <li key={i}>{step}</li>)}
                          </ol>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-secondary)" }}>Step 2 · Paste your credentials</div>
                          <input
                            className="form-input"
                            style={{ fontSize: 12, padding: "6px 10px" }}
                            placeholder={`${provider.idLabel} — ${provider.idPlaceholder}`}
                            value={form.clientId}
                            onChange={(e) => setAppForm(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], clientId: e.target.value } }))}
                            autoComplete="off"
                          />
                          <input
                            className="form-input"
                            style={{ fontSize: 12, padding: "6px 10px" }}
                            type="password"
                            placeholder={`${provider.secretLabel} — ${provider.secretPlaceholder}`}
                            value={form.clientSecret}
                            onChange={(e) => setAppForm(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], clientSecret: e.target.value } }))}
                            autoComplete="new-password"
                          />
                          <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
                            <button
                              className="btn btn-primary"
                              style={{ flex: 1, justifyContent: "center", fontSize: 12, padding: "6px 12px", background: accentColor, border: "none" }}
                              disabled={cfg.saving || !form.clientId.trim() || !form.clientSecret.trim()}
                              onClick={() => saveAppCreds(provider.id)}
                            >
                              {cfg.saving ? "Saving…" : "💾 Save & Continue"}
                            </button>
                            {cfg.configured && (
                              <button className="btn btn-ghost" style={{ fontSize: 12, padding: "6px 12px" }}
                                onClick={() => setAppConfig(prev => ({ ...prev, [provider.id]: { ...prev[provider.id], showForm: false } }))}>
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 8, opacity: 0.7 }}>
                          🔒 Encrypted and stored securely — never exposed or shared.
                        </div>
                      </div>
                    )}

                    {/* Step 3 — Connect button or Connected state */}
                    {cfg.configured && !showSetupForm && (
                      <div style={{ marginTop: 8 }}>
                        {provider.authState.checking ? (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "4px 0" }}>Checking…</div>
                        ) : provider.authState.connected ? (
                          <div className="google-auth-connected">
                            <div className="google-auth-email">✅ {provider.connectedLabel || "Connected"}</div>
                            <button className="btn btn-danger" style={{ padding: "3px 10px", fontSize: 11, flexShrink: 0 }} onClick={provider.onDisconnect}>
                              Disconnect
                            </button>
                          </div>
                        ) : (
                          <a href={provider.connectHref} className="btn btn-primary"
                            style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", textDecoration: "none", background: accentColor, border: "none", color: "white", fontSize: 13, padding: "7px 14px" }}>
                            Connect with {provider.label.split(" ")[0]}
                          </a>
                        )}
                      </div>
                    )}

                    {cfg.configured && !cfg.checking && !provider.authState.connected && !showSetupForm && (
                      <button className="btn btn-ghost"
                        style={{ fontSize: 10, padding: "2px 0", marginTop: 4, color: "var(--text-muted)", opacity: 0.55 }}
                        onClick={() => removeAppCreds(provider.id)}>
                        Remove app credentials
                      </button>
                    )}
                  </div>
                );
              })}

              <div className="divider" style={{ margin: "12px 0" }} />
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>API Credentials — Social Media</div>

              {/* ── Social Platform Quick Setup Cards ── */}
              {[
                {
                  id: "twitter",
                  icon: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                  ),
                  label: "Twitter / X",
                  color: "#000000",
                  credType: "twitterApi",
                  consoleUrl: "https://developer.twitter.com/en/portal/projects-and-apps",
                  consoleName: "Twitter Developer Portal",
                  instructions: [
                    "Create a Project & App → set App permissions to Read and Write",
                    "Go to Keys and Tokens tab → generate all 4 keys below",
                  ],
                  fields: [
                    { key: "apiKey",            label: "API Key (Consumer Key)",         placeholder: "xxxxxxxxxxxxxxxxxxxxxxx",         secret: false },
                    { key: "apiSecret",         label: "API Secret (Consumer Secret)",   placeholder: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", secret: true },
                    { key: "accessToken",       label: "Access Token",                   placeholder: "000000000-xxxxxxxxxxxxxxxxxx",     secret: false },
                    { key: "accessTokenSecret", label: "Access Token Secret",            placeholder: "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", secret: true },
                  ],
                },
                {
                  id: "whatsapp",
                  icon: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.890-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.106"/>
                    </svg>
                  ),
                  label: "WhatsApp Business",
                  color: "#25D366",
                  credType: "whatsappApi",
                  consoleUrl: "https://developers.facebook.com/apps",
                  consoleName: "Meta Developer Portal",
                  instructions: [
                    "In your Meta App → Add the WhatsApp product → API Setup",
                    "Copy the Phone Number ID shown on that page",
                    "Go to Meta Business Settings → Users → System Users → Create Admin user",
                    "Add Assets → your App → Full Control → Generate Token (select whatsapp_business_messaging)",
                  ],
                  fields: [
                    { key: "phoneNumberId", label: "Phone Number ID",            placeholder: "123456789012345",   secret: false },
                    { key: "accessToken",   label: "System User Access Token",   placeholder: "EAAxxxxxxxx…",      secret: true  },
                  ],
                },
                {
                  id: "discord",
                  icon: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/>
                    </svg>
                  ),
                  label: "Discord",
                  color: "#5865F2",
                  credType: "discordApi",
                  consoleUrl: "https://discord.com/developers/applications",
                  consoleName: "Discord Developer Portal",
                  instructions: [
                    "Easiest (Webhook): Channel Settings → Integrations → Webhooks → New Webhook → Copy URL",
                    "OR (Bot): Developer Portal → New Application → Bot → Reset Token → copy token",
                    "Fill either the Webhook URL (easier) OR the Bot Token below — not both",
                  ],
                  fields: [
                    { key: "webhookUrl", label: "Webhook URL (easiest option)", placeholder: "https://discord.com/api/webhooks/…", secret: false },
                    { key: "botToken",   label: "Bot Token (if using a bot)",   placeholder: "MTxxxxxx.xxxxxx.xxxxxxxxxxxx",           secret: true  },
                  ],
                },
              ].map((platform) => (
                <PlatformCredCard
                  key={platform.id}
                  platform={platform}
                  credentials={credentials}
                  setCredentials={setCredentials}
                  API={API}
                  toast={toast}
                />
              ))}

              <div className="divider" style={{ margin: "12px 0" }} />
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>Other API Credentials</div>

              <div className="cred-form">
                <div>
                  <div className="form-label">Name</div>
                  <input
                    className="form-input"
                    placeholder="My Telegram Bot"
                    value={credForm.name}
                    onChange={(e) => setCredForm({ ...credForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <div className="form-label">Type</div>
                  <input
                    className="form-input"
                    placeholder="telegramBot"
                    value={credForm.type}
                    onChange={(e) => setCredForm({ ...credForm, type: e.target.value })}
                  />
                </div>
                <div>
                  <div className="form-label">Data (JSON)</div>
                  <textarea
                    className="form-input form-textarea"
                    placeholder='{"botToken": "123456:ABC-DEF..."}'
                    value={credForm.data}
                    onChange={(e) => setCredForm({ ...credForm, data: e.target.value })}
                    rows={4}
                  />
                </div>
                <button className="btn btn-primary" onClick={saveCredential} style={{ justifyContent: "center" }}>
                  💾 Save Credential
                </button>
              </div>
              <div className="divider" />
              <div className="cred-list">
                {credentials.length === 0 ? (
                  <div style={{ color: "var(--text-muted)", fontSize: 13, textAlign: "center", paddingTop: 8 }}>
                    No credentials yet.
                  </div>
                ) : (
                  credentials.map((c) => (
                    <div key={c.id} className="cred-item">
                      <div className="cred-item-name">🔑 {c.name}</div>
                      <div className="cred-item-type">{c.type}</div>
                      <div style={{ display: "flex", gap: "4px" }}>
                        <button
                          className="btn btn-ghost"
                          style={{ padding: "3px 8px", fontSize: 11 }}
                          onClick={() => editCredential(c.id)}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-danger"
                          style={{ padding: "3px 8px", fontSize: 11 }}
                          onClick={() => deleteCredential(c.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        );

      default:
        return null;
    }
  };

  // ─── Main Render ───────────────────────────────────────────────────────────
  return (
    <div className="app">
      {/* ── Toolbar ── */}
      <header className="toolbar">
        <div className="toolbar-logo">
          <div className="toolbar-logo-icon">⚡</div>
          <h1>FlowForge</h1>
        </div>

        <div className="divider" style={{ width: 1, height: 24, margin: "0 4px" }} />

        <div className="toolbar-workflow-name">
          {activeWorkflow ? (
            <>
              <input
                ref={nameInputRef}
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                onBlur={(e) => renameWorkflow(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }}
                title="Click to rename workflow"
              />
              <span className="workflow-id-badge" title="Workflow ID — use this for webhooks and API calls">{activeWorkflow.id}</span>
            </>
          ) : (
            <span className="no-workflow">← Select or create a workflow</span>
          )}
        </div>

        <div className="toolbar-actions">
          {activeWorkflow && (
            <>
              <div className="toolbar-status">
                <div className="dot" />
                <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Active</span>
              </div>
              <button
                className={`btn ${running ? "btn-ghost" : "btn-primary"}`}
                onClick={runWorkflow}
                disabled={running}
                title="Run the workflow manually"
              >
                {running ? "⏳ Running…" : "▶ Run"}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setShowTemplateModal(true)}
                title="Save as Template"
                style={{ fontSize: 11, padding: "5px 8px" }}
              >
                📋 Save Template
              </button>
            </>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => setHelpOpen(true)}
            title="Open Help"
          >
            ❓ Help
          </button>

          {/* Back-to-dashboard for admins */}
          {user?.role === "admin" && (
            <button
              className="btn btn-ghost"
              onClick={() => navigate("/admin/dashboard")}
              title="Back to Admin Dashboard"
              style={{ fontSize: 11, padding: "5px 10px", borderColor: "rgba(99,102,241,0.3)", color: "#a5b4fc" }}
            >
              ← Dashboard
            </button>
          )}

          {/* User avatar + dropdown */}
          <UserMenu user={user} logout={logout} navigate={navigate} />
        </div>
      </header>

      {/* ── Main Area ── */}
      <div className="main">
        {/* ── Icon Nav Bar ── */}
        <nav className="icon-nav">
          {NAV_ITEMS.map((item) => (
            <div
              key={item.id}
              className={`nav-item ${activeTab === item.id ? "active" : ""}`}
              onClick={() => {
                setActiveTab(item.id);
                setPanelCollapsed(false);
              }}
            >
              <span>{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </div>
          ))}
          <div className="nav-spacer" />
          <div
            className="nav-item"
            onClick={() => setHelpOpen(true)}
          >
            <span>❓</span>
            <span className="nav-label">Help</span>
          </div>
        </nav>

        {/* ── Side Panel ── */}
        <div className={`side-panel ${panelCollapsed ? "collapsed" : ""}`}>
          {renderPanel()}
        </div>

        {/* ── Canvas ── */}
        <div className="canvas">
          {activeWorkflow ? (
            <WorkflowCanvas
              key={activeWorkflow.id}
              workflow={activeWorkflow}
              onSave={saveWorkflow}
            />
          ) : (
            <div className="empty-state">
              <div className="empty-state-icon">⚡</div>
              <h2>Welcome to FlowForge</h2>
              <p>Create a workflow or load a template to get started automating your tasks.</p>
              <div className="empty-state-actions">
                <button className="btn btn-primary" onClick={createWorkflow}>
                  + New Workflow
                </button>
                <button className="btn btn-ghost" onClick={() => { setActiveTab("templates"); setPanelCollapsed(false); }}>
                  📋 Browse Templates
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Save Template Modal ── */}
      <SaveTemplateModal
        open={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        onSave={saveWorkflowAsTemplate}
      />

      {/* ── Help Panel ── */}
      <HelpPanel
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        activeWorkflowId={activeWorkflow?.id}
      />

      {/* ── Toast Notifications ── */}
      <ToastContainer />
    </div>
  );
}
