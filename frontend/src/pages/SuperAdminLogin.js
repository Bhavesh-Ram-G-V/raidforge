import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";
const BACKEND = process.env.REACT_APP_BACKEND_URL || "http://localhost:3001";

export default function SuperAdminLogin() {
  const { login, isSuperAdmin, loading } = useAuth();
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
        window.history.replaceState({}, document.title, "/super-admin");
        navigate("/super-admin", { replace: true });
      }
    } else if (status === "error") {
      const reason = params.get("reason");
      const msgs = {
        not_authorized:     "This Google account is not authorised as a Super Admin.",
        not_super_admin:    "This account does not have Super Admin access.",
        account_inactive:   "Your account is inactive. Contact support.",
        google_unavailable: "Google sign-in is temporarily unavailable. Please try email & password or try again shortly.",
        network_error:      "A network error occurred. Please check your connection and try again.",
        timeout:            "The request timed out. Please try again in a moment.",
        oauth_expired:      "The sign-in link expired. Please try again.",
        oauth_config:       "Google sign-in is misconfigured. Please contact the platform administrator.",
        auth_failed:        "Sign-in failed. Please try again or use email & password.",
        access_denied:      "You cancelled the Google sign-in. Try again when you're ready.",
        missing_code:       "Sign-in was interrupted. Please try again.",
      };
      setError(msgs[reason] || "Sign-in failed. Please try again.");
      window.history.replaceState({}, document.title, "/super-admin");
    }
  }, [login, navigate]);

  // Redirect if already logged in
  useEffect(() => {
    if (!loading && isSuperAdmin) navigate("/super-admin", { replace: true });
  }, [loading, isSuperAdmin, navigate]);

  const handleGoogleLogin = () => {
    window.location.href = `${BACKEND}/api/platform-auth/google`;
  };

  const handlePasswordLogin = async (e) => {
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

      // Forced password reset on first login
      if (data.requiresPasswordReset) {
        sessionStorage.setItem("pf_reset_token", data.resetToken);
        navigate("/set-password", { replace: true });
        return;
      }

      if (data.role !== "super_admin") throw new Error("This portal is for Super Admins only.");
      login(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="sa-login-root">
      {/* Animated background orbs */}
      <div className="sa-orbs-bg">
        <div className="sa-orb sa-orb-1" />
        <div className="sa-orb sa-orb-2" />
        <div className="sa-orb sa-orb-3" />
      </div>

      <div className="sa-login-card">
        {/* Logo / brand */}
        <div className="sa-brand">
          <div className="sa-logo">⚡</div>
          <h1 className="sa-product-name">FlowForge</h1>
          <p className="sa-tagline">Super Admin Portal</p>
        </div>

        {/* Badge */}
        <div className="sa-admin-badge">
          <span className="sa-badge-dot" />
          Restricted Access
        </div>

        {/* Error */}
        {error && (
          <div className="sa-error-box">
            <span>⚠️</span> {error}
          </div>
        )}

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

        {/* Divider */}
        <div className="sa-divider">
          <span>or continue with email</span>
        </div>

        {/* Email/password form */}
        <form onSubmit={handlePasswordLogin} className="sa-form">
          <div className="sa-field">
            <label className="sa-label">Email Address</label>
            <input
              className="sa-input"
              type="email"
              placeholder="admin@company.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div className="sa-field">
            <label className="sa-label">Password</label>
            <div className="sa-input-wrap">
              <input
                className="sa-input"
                type={showPwd ? "text" : "password"}
                placeholder="••••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button type="button" className="sa-pwd-toggle" onClick={() => setShowPwd(v => !v)}>
                {showPwd ? "🙈" : "👁"}
              </button>
            </div>
          </div>
          <button className="sa-submit-btn" type="submit" disabled={submitting}>
            {submitting ? <span className="sa-spinner" /> : "Sign In"}
          </button>
          <div style={{ textAlign: "right", marginTop: 8 }}>
            <a href="/forgot-password" className="sa-link" style={{ fontSize: 12 }}>Forgot password?</a>
          </div>
        </form>

        <p className="sa-footer-note">
          This portal is restricted to FlowForge Super Admins only.<br />
          If you're looking for your company's workspace,{" "}
          <a href="/admin/login" className="sa-link">sign in here</a>.
        </p>
      </div>
    </div>
  );
}

function LoadingScreen() {
  return (
    <div className="sa-loading">
      <div className="sa-loading-spinner" />
    </div>
  );
}
