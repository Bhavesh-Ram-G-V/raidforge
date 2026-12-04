import React, { useState, useEffect } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";
const BACKEND = process.env.REACT_APP_BACKEND_URL || "http://localhost:3001";

export default function UnifiedLogin() {
  const { login, isUser, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Mode: "user" | "admin"
  const [mode, setMode] = useState(() => {
    if (location.pathname.includes("/admin")) return "admin";
    return "user";
  });

  const [email, setEmail]           = useState("");
  const [password, setPassword]     = useState("");
  const [error, setError]           = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPwd, setShowPwd]       = useState(false);

  // Handle Google OAuth redirect back
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("platform_auth");
    if (status === "success") {
      const token = params.get("token");
      if (token) {
        login(token);
        window.history.replaceState({}, document.title, window.location.pathname);
        if (mode === "admin") navigate("/admin/dashboard", { replace: true });
        else navigate("/app", { replace: true });
      }
    } else if (status === "error") {
      const reason = params.get("reason");
      setError(reason ? `Sign-in error: ${reason}` : "Sign-in failed. Please try again.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [login, navigate, mode]);

  useEffect(() => {
    if (!loading) {
      if (isAdmin && mode === "admin") navigate("/admin/dashboard", { replace: true });
      else if (isUser && mode === "user") navigate("/app", { replace: true });
    }
  }, [loading, isUser, isAdmin, navigate, mode]);

  const handleGoogleLogin = () => {
    const roleParam = mode === "admin" ? "admin" : "user";
    window.location.href = `${BACKEND}/api/platform-auth/google?role=${roleParam}`;
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) return setError("Please enter your email and password.");
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/platform-auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");

      if (data.requiresPasswordReset) {
        sessionStorage.setItem("pf_reset_token", data.resetToken);
        navigate("/set-password", { replace: true });
        return;
      }

      login(data.token);
      if (data.role === "admin" || data.role === "super_admin") {
        navigate("/admin/dashboard", { replace: true });
      } else {
        navigate("/app", { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;

  return (
    <div className="al-root" style={{ background: "#06090e", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      
      {/* Background ambient light */}
      <div className="sa-orbs-bg">
        <div className="sa-orb sa-orb-1" style={{ background: "radial-gradient(circle, rgba(5,150,105,0.15) 0%, transparent 70%)" }} />
        <div className="sa-orb sa-orb-2" style={{ background: "radial-gradient(circle, rgba(16,185,129,0.15) 0%, transparent 70%)" }} />
      </div>

      <div className="sa-login-card" style={{ maxWidth: 420, width: "100%", background: "#0b0f19", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16, padding: 32, boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
        
        {/* Brand Header */}
        <div className="sa-brand" style={{ textAlign: "center", marginBottom: 20 }}>
          <Link to="/" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: "linear-gradient(135deg, #059669, #10b981)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18 }}>
              ⚡
            </div>
            <h1 className="sa-product-name" style={{ fontSize: 24, margin: 0, color: "#fff" }}>FlowForge</h1>
          </Link>
          <p className="sa-tagline" style={{ color: "#94a3b8", fontSize: 13, margin: 0 }}>Workflow Automation Sign In</p>
        </div>

        {/* User / Admin Mode Toggle Tabs */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "rgba(255,255,255,0.04)", padding: 4, borderRadius: 10, marginBottom: 20 }}>
          <button
            type="button"
            onClick={() => { setMode("user"); setError(""); }}
            style={{
              padding: "9px 12px", borderRadius: 8, border: "none",
              background: mode === "user" ? "linear-gradient(135deg, #059669, #10b981)" : "transparent",
              color: mode === "user" ? "#fff" : "#94a3b8",
              fontWeight: 600, fontSize: 13, cursor: "pointer",
            }}
          >
            👤 Team Member
          </button>
          <button
            type="button"
            onClick={() => { setMode("admin"); setError(""); }}
            style={{
              padding: "9px 12px", borderRadius: 8, border: "none",
              background: mode === "admin" ? "linear-gradient(135deg, #059669, #10b981)" : "transparent",
              color: mode === "admin" ? "#fff" : "#94a3b8",
              fontWeight: 600, fontSize: 13, cursor: "pointer",
            }}
          >
            🏢 Company Admin
          </button>
        </div>

        {/* Error Box */}
        {error && (
          <div className="sa-error-box" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", padding: 10, borderRadius: 8, fontSize: 13, marginBottom: 16, display: "flex", gap: 8, alignItems: "center" }}>
            <span>⚠️</span> {error}
          </div>
        )}

        {/* Google OAuth Sign In */}
        <button
          type="button"
          className="sa-google-btn"
          onClick={handleGoogleLogin}
          style={{ width: "100%", padding: "11px 16px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.03)", color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 18 }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18">
            <path fill="#4285F4" d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.1.83-.64 2.08-1.84 2.92l2.84 2.2c1.7-1.57 2.68-3.88 2.68-6.62z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.84-2.2c-.76.53-1.78.9-3.12.9-2.38 0-4.4-1.57-5.12-3.74L.97 13.04C2.45 15.98 5.48 18 9 18z"/>
            <path fill="#FBBC05" d="M3.88 10.78A5.54 5.54 0 0 1 3.58 9c0-.62.1-1.22.3-1.78L.97 4.96A9.008 9.008 0 0 0 0 9c0 1.45.35 2.82.97 4.04l2.91-2.26z"/>
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0 5.48 0 2.45 2.02.97 4.96l2.91 2.26C4.6 5.15 6.62 3.58 9 3.58z"/>
          </svg>
          Continue with Google
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.08)" }} />
          <span style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase" }}>OR EMAIL</span>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.08)" }} />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label className="sad-field-label">Email Address</label>
            <input
              type="email"
              className="sad-field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === "admin" ? "admin@company.com" : "user@company.com"}
              required
              autoFocus
              style={{ marginTop: 4 }}
            />
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="sad-field-label">Password</label>
              <Link to="/forgot-password" style={{ fontSize: 12, color: "#10b981", textDecoration: "none" }}>Forgot?</Link>
            </div>
            <div style={{ position: "relative", marginTop: 4 }}>
              <input
                type={showPwd ? "text" : "password"}
                className="sad-field-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                style={{ position: "absolute", right: 10, top: 10, background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 12 }}
              >
                {showPwd ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              padding: "12px", borderRadius: 8, border: "none",
              background: "linear-gradient(135deg, #059669, #10b981)",
              color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", marginTop: 6,
            }}
          >
            {submitting ? "Signing in…" : `Sign In as ${mode === "admin" ? "Admin" : "Team Member"}`}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: 20 }}>
          <Link to="/" style={{ fontSize: 13, color: "#94a3b8", textDecoration: "none" }}>
            ← Back to Public Website
          </Link>
        </div>

      </div>
    </div>
  );
}
