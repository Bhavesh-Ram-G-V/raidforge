import React, { useState } from "react";
import { Link } from "react-router-dom";

const API = process.env.REACT_APP_API_URL || "/api";

export default function ForgotPassword() {
  const [email, setEmail]       = useState("");
  const [sent, setSent]         = useState(false);
  const [error, setError]       = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Please enter your email address.");
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/platform-auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Request failed");
      }
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="al-root">
      <div className="sa-orbs-bg">
        <div className="sa-orb sa-orb-1" style={{ background: "radial-gradient(circle, rgba(99,102,241,0.2) 0%, transparent 70%)" }} />
        <div className="sa-orb sa-orb-2" style={{ background: "radial-gradient(circle, rgba(139,92,246,0.2) 0%, transparent 70%)" }} />
      </div>

      <div className="sa-login-card">
        <div className="sa-brand">
          <div className="sa-logo">⚡</div>
          <h1 className="sa-product-name">FlowForge</h1>
          <p className="sa-tagline">Password Recovery</p>
        </div>

        <div className="sa-admin-badge" style={{ background: "rgba(99,102,241,0.1)", color: "#a5b4fc", borderColor: "rgba(99,102,241,0.2)" }}>
          <span className="sa-badge-dot" style={{ background: "#6366f1" }} />
          Reset Request
        </div>

        {sent ? (
          <div style={{ textAlign: "center", padding: "16px 0" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>📬</div>
            <h3 style={{ color: "#e8ecf4", margin: "0 0 8px", fontSize: 18 }}>Check your inbox</h3>
            <p style={{ color: "#8892a4", fontSize: 13, lineHeight: 1.6, margin: 0 }}>
              If an account associated with <strong style={{ color: "#e8ecf4" }}>{email}</strong> exists, you'll receive a password reset link shortly.
            </p>
            <Link
              to="/user/login"
              className="sa-submit-btn"
              style={{ display: "block", marginTop: 24, textDecoration: "none", textAlign: "center", background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
            >
              ← Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="sa-form">
            {error && <div className="sa-error-box"><span>⚠️</span> {error}</div>}

            <div className="sa-field">
              <label className="sa-label">Email Address</label>
              <input
                className="sa-input"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                autoFocus
              />
            </div>

            <button
              type="submit"
              className="sa-submit-btn"
              disabled={submitting}
              style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
            >
              {submitting ? <span className="sa-spinner" /> : "Send Reset Link"}
            </button>

            <p className="sa-footer-note" style={{ textAlign: "center", marginTop: 16 }}>
              Remembered your password?{" "}
              <Link to="/user/login" className="sa-link">Sign in here</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
