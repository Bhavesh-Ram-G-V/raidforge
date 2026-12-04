import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";

const API = process.env.REACT_APP_API_URL || "/api";

export default function ResetPassword() {
  const { token }  = useParams();
  const navigate   = useNavigate();

  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm]         = useState("");
  const [error, setError]             = useState("");
  const [done, setDone]               = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [strength, setStrength]       = useState(0);
  const [showNew, setShowNew]         = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    let s = 0;
    if (newPassword.length >= 8)  s++;
    if (newPassword.length >= 12) s++;
    if (/[A-Z]/.test(newPassword)) s++;
    if (/[0-9]/.test(newPassword)) s++;
    if (/[^A-Za-z0-9]/.test(newPassword)) s++;
    setStrength(s);
  }, [newPassword]);

  const strengthColor = ["", "#ef4444", "#f59e0b", "#eab308", "#22c55e", "#10b981"][strength] || "#1e293b";
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong", "Very strong"][strength] || "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (newPassword !== confirm) return setError("Passwords do not match.");
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/platform-auth/reset-password/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reset failed");
      setDone(true);
      setTimeout(() => navigate("/user/login", { replace: true }), 3000);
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
          <div className="sa-logo">🔑</div>
          <h1 className="sa-product-name">FlowForge</h1>
          <p className="sa-tagline">Set New Password</p>
        </div>

        <div className="sa-admin-badge" style={{ background: "rgba(99,102,241,0.1)", color: "#a5b4fc", borderColor: "rgba(99,102,241,0.2)" }}>
          <span className="sa-badge-dot" style={{ background: "#6366f1" }} />
          Password Reset
        </div>

        {done ? (
          <div style={{ textAlign: "center", padding: "16px 0" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
            <h3 style={{ color: "#e8ecf4", margin: "0 0 8px", fontSize: 18 }}>Password Updated!</h3>
            <p style={{ color: "#8892a4", fontSize: 13, lineHeight: 1.6, margin: "0 0 20px" }}>
              Your password has been successfully reset. Redirecting to sign in page…
            </p>
            <Link
              to="/user/login"
              className="sa-submit-btn"
              style={{ display: "block", textDecoration: "none", textAlign: "center", background: "linear-gradient(135deg, #22c55e, #16a34a)" }}
            >
              Sign In Now →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="sa-form">
            {error && <div className="sa-error-box"><span>⚠️</span> {error}</div>}

            <div className="sa-field">
              <label className="sa-label">New Password</label>
              <div className="sa-input-wrap">
                <input
                  className="sa-input"
                  type={showNew ? "text" : "password"}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  autoFocus
                />
                <button type="button" className="sa-pwd-toggle" onClick={() => setShowNew(v => !v)}>
                  {showNew ? "🙈" : "👁"}
                </button>
              </div>
              {newPassword.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[1, 2, 3, 4, 5].map(i => (
                      <div
                        key={i}
                        style={{
                          flex: 1,
                          height: 3,
                          borderRadius: 2,
                          background: i <= strength ? strengthColor : "#1e293b",
                          transition: "background 0.3s",
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: strengthColor, marginTop: 4 }}>{strengthLabel}</div>
                </div>
              )}
            </div>

            <div className="sa-field">
              <label className="sa-label">Confirm Password</label>
              <div className="sa-input-wrap">
                <input
                  className="sa-input"
                  type={showConfirm ? "text" : "password"}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  placeholder="Repeat password"
                  required
                />
                <button type="button" className="sa-pwd-toggle" onClick={() => setShowConfirm(v => !v)}>
                  {showConfirm ? "🙈" : "👁"}
                </button>
              </div>
              {confirm && newPassword !== confirm && (
                <div style={{ fontSize: 11, color: "#ef4444", marginTop: 4 }}>Passwords do not match</div>
              )}
            </div>

            <button
              type="submit"
              className="sa-submit-btn"
              disabled={submitting}
              style={{ background: "linear-gradient(135deg, #6366f1, #8b5cf6)" }}
            >
              {submitting ? <span className="sa-spinner" /> : "Update Password"}
            </button>

            <p className="sa-footer-note" style={{ textAlign: "center", marginTop: 16 }}>
              <Link to="/user/login" className="sa-link">← Cancel and return to Sign In</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
