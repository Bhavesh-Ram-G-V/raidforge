import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";
const BACKEND = process.env.REACT_APP_BACKEND_URL || "http://localhost:3001";

export default function AdminLogin() {
  const { login, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  // Handle Google OAuth redirect back
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("platform_auth");
    if (status === "success") {
      const token = params.get("token");
      if (token) {
        login(token);
        window.history.replaceState({}, document.title, window.location.pathname);
        navigate("/admin/dashboard", { replace: true });
      }
    } else if (status === "error") {
      const reason = params.get("reason");
      const msgs = {
        not_authorized:     "No admin account found for this Google address. Contact your Super Admin.",
        account_inactive:   "Your account is inactive. Contact your Super Admin.",
        google_unavailable: "Google sign-in is temporarily unavailable. Please use email & password instead.",
        network_error:      "A network error occurred. Please try again.",
        timeout:            "The request timed out. Please try again.",
        oauth_expired:      "The sign-in link expired. Please try again.",
        oauth_config:       "Google sign-in is misconfigured. Contact the platform administrator.",
        auth_failed:        "Sign-in failed. Please try again or use email & password.",
        access_denied:      "Sign-in was cancelled. Try again when you're ready.",
        missing_code:       "Sign-in was interrupted. Please try again.",
      };
      setError(msgs[reason] || "Sign-in failed. Please try again.");
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [login, navigate]);

  useEffect(() => {
    if (!loading && isAdmin) navigate("/admin/dashboard", { replace: true });
  }, [loading, isAdmin, navigate]);

  const handleGoogleLogin = () => {
    window.location.href = `${BACKEND}/api/platform-auth/google?role=admin`;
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
        body: JSON.stringify({ email: email.trim(), password, role: "admin" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");

      // Forced password reset
      if (data.requiresPasswordReset) {
        sessionStorage.setItem("pf_reset_token", data.resetToken);
        navigate("/set-password", { replace: true });
        return;
      }

      if (!["admin", "super_admin"].includes(data.role)) {
        throw new Error("This portal is for Administrators only. Use your company's user login.");
      }
      login(data.token);
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;

  return (
    <div className="al-root">
      <div className="sa-orbs-bg">
        <div className="sa-orb sa-orb-1" style={{ background: "radial-gradient(circle, rgba(99,102,241,0.25) 0%, transparent 70%)" }} />
        <div className="sa-orb sa-orb-2" style={{ background: "radial-gradient(circle, rgba(59,130,246,0.2) 0%, transparent 70%)" }} />
      </div>

      <div className="sa-login-card">
        <div className="sa-brand">
          <div className="sa-logo">⚡</div>
          <h1 className="sa-product-name">FlowForge</h1>
          <p className="sa-tagline">Administrator Sign In</p>
        </div>

        <div className="sa-admin-badge" style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", borderColor: "rgba(59,130,246,0.2)" }}>
          <span className="sa-badge-dot" style={{ background: "#3b82f6" }} />
          Admin Portal
        </div>

        {error && <div className="sa-error-box"><span>⚠️</span> {error}</div>}

        {/* Google login */}
        <button className="sa-google-btn" onClick={handleGoogleLogin}>
          <svg width="20" height="20" viewBox="0 0 48 48">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.8 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.2-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 19 13 24 13c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.5 35.6 26.9 36.5 24 36.5c-5.2 0-9.6-3.2-11.2-7.7L6 33.7C9.4 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.2 5.6l.1-.1 6.2 5.2C36.9 40.3 44 35 44 24c0-1.2-.1-2.2-.4-3.5z" />
          </svg>
          Sign in with Google
        </button>

        <div className="sa-divider">
          <span>or continue with email</span>
        </div>

        <form onSubmit={handleLogin} className="sa-form">
          <div className="sa-field">
            <label className="sa-label">Email Address</label>
            <input className="sa-input" type="email" placeholder="you@company.com"
              value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          <div className="sa-field">
            <label className="sa-label">Password</label>
            <div className="sa-input-wrap">
              <input className="sa-input" type={showPwd ? "text" : "password"} placeholder="••••••••"
                value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
              <button type="button" className="sa-pwd-toggle" onClick={() => setShowPwd(v => !v)}>
                {showPwd ? "🙈" : "👁"}
              </button>
            </div>
          </div>
          <button className="sa-submit-btn" type="submit" disabled={submitting}
            style={{ background: "linear-gradient(135deg, #3b82f6, #6366f1)" }}>
            {submitting ? <span className="sa-spinner" /> : "Sign In"}
          </button>
          <div style={{ textAlign: "right", marginTop: 8 }}>
            <a href="/forgot-password" className="sa-link" style={{ fontSize: 12 }}>Forgot password?</a>
          </div>
        </form>

        <p className="sa-footer-note">
          Don't have an account yet? Your super admin will send you an invite link.
          <br />
          Team member?{" "}
          <a href="/user/login" className="sa-link">Sign in here</a>.
        </p>
      </div>
    </div>
  );
}
