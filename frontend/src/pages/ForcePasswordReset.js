import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "http://localhost:3001/api";

export default function ForcePasswordReset() {
  const { login } = useAuth();
  const navigate  = useNavigate();

  const [newPassword, setNewPassword]     = useState("");
  const [confirm, setConfirm]             = useState("");
  const [error, setError]                 = useState("");
  const [submitting, setSubmitting]       = useState(false);
  const [resetToken, setResetToken]       = useState(null);
  const [strength, setStrength]           = useState(0);

  useEffect(() => {
    const t = sessionStorage.getItem("pf_reset_token");
    if (!t) { navigate("/", { replace: true }); return; }
    setResetToken(t);
  }, [navigate]);

  useEffect(() => {
    let s = 0;
    if (newPassword.length >= 12) s++;
    if (/[A-Z]/.test(newPassword)) s++;
    if (/[0-9]/.test(newPassword)) s++;
    if (/[^A-Za-z0-9]/.test(newPassword)) s++;
    setStrength(s);
  }, [newPassword]);

  const strengthLabel = ["Weak", "Fair", "Good", "Strong"][strength - 1] || "";
  const strengthColor = ["#ef4444", "#f59e0b", "#22c55e", "#6366f1"][strength - 1] || "#374151";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 12) return setError("Password must be at least 12 characters.");
    if (newPassword !== confirm) return setError("Passwords do not match.");
    if (strength < 2) return setError("Please choose a stronger password.");
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/platform-auth/change-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${resetToken}`,
        },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to set password");
      sessionStorage.removeItem("pf_reset_token");
      login(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-root">
      <div className="login-bg">
        <div className="login-orb login-orb-1" />
        <div className="login-orb login-orb-2" />
      </div>

      <div className="login-card" style={{ maxWidth: 440 }}>
        <div className="login-logo-wrap">
          <div className="login-logo-icon">🔐</div>
          <h1 className="login-brand">Set New Password</h1>
          <p className="login-tagline">
            For security, you must choose a new password before continuing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {error && (
            <div className="login-error">
              <span>⚠️</span> {error}
            </div>
          )}

          <div className="login-field">
            <label className="login-label">New Password</label>
            <input
              className="login-input"
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="At least 12 characters"
              required
              autoFocus
            />
            {newPassword.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <div style={{ height: 4, borderRadius: 2, background: "#1e293b", overflow: "hidden" }}>
                  <div style={{
                    width: `${(strength / 4) * 100}%`,
                    height: "100%",
                    background: strengthColor,
                    transition: "width 0.3s, background 0.3s",
                  }} />
                </div>
                <span style={{ fontSize: 11, color: strengthColor, marginTop: 4, display: "block" }}>
                  {strengthLabel}
                </span>
              </div>
            )}
          </div>

          <div className="login-field">
            <label className="login-label">Confirm New Password</label>
            <input
              className="login-input"
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Repeat password"
              required
            />
          </div>

          <ul style={{ fontSize: 11, color: "#64748b", margin: "0 0 8px 16px", lineHeight: 1.8 }}>
            <li style={{ color: newPassword.length >= 12 ? "#22c55e" : "#64748b" }}>At least 12 characters</li>
            <li style={{ color: /[A-Z]/.test(newPassword) ? "#22c55e" : "#64748b" }}>One uppercase letter</li>
            <li style={{ color: /[0-9]/.test(newPassword) ? "#22c55e" : "#64748b" }}>One number</li>
          </ul>

          <button
            type="submit"
            className="login-btn-primary"
            disabled={submitting}
          >
            {submitting ? "Setting password…" : "Set Password & Continue →"}
          </button>
        </form>
      </div>
    </div>
  );
}
