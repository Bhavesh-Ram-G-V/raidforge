import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";

export default function InviteRedeem() {
  const { token } = useParams();
  const { login } = useAuth();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Validate token on mount
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API}/platform-auth/invite/${token}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setInvite(data);
      } catch (err) {
        setLoadError(err.message || "Invalid or expired invite link.");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/platform-auth/invite/${token}/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, fullName: fullName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      login(data.token);
      // Redirect based on role
      navigate(data.role === "super_admin" ? "/super-admin" : "/app", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="sa-loading"><div className="sa-loading-spinner" /></div>;

  const roleColors = {
    admin: { bg: "rgba(59,130,246,0.12)", color: "#60a5fa", dot: "#3b82f6", label: "Administrator", grad: "linear-gradient(135deg, #3b82f6, #6366f1)" },
    user:  { bg: "rgba(34,197,94,0.1)",   color: "#4ade80", dot: "#22c55e", label: "Team Member",   grad: "linear-gradient(135deg, #22c55e, #16a34a)" },
  };
  const rc = roleColors[invite?.role] || roleColors.user;

  if (loadError) {
    return (
      <div className="al-root">
        <div className="sa-orb sa-orb-1" />
        <div className="sa-login-card">
          <div className="sa-brand">
            <div className="sa-logo">⚡</div>
            <h1 className="sa-product-name">FlowForge</h1>
          </div>
          <div className="sa-error-box" style={{ marginTop: 16 }}>
            <span>⚠️</span> {loadError}
          </div>
          <p className="sa-footer-note" style={{ marginTop: 16 }}>
            This invite link may have expired or already been used.<br />
            Contact your administrator for a new invite.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="al-root">
      <div className="sa-orb sa-orb-1" />
      <div className="sa-orb sa-orb-2" />

      <div className="sa-login-card">
        <div className="sa-brand">
          <div className="sa-logo">⚡</div>
          <h1 className="sa-product-name">FlowForge</h1>
          <p className="sa-tagline">Accept Invitation</p>
        </div>

        <div className="sa-admin-badge" style={{ background: rc.bg, color: rc.color, borderColor: "transparent" }}>
          <span className="sa-badge-dot" style={{ background: rc.dot }} />
          Joining as {rc.label}
          {invite?.companyName ? ` at ${invite.companyName}` : ""}
        </div>

        <div className="invite-welcome">
          <p>Welcome! You've been invited to join <strong>{invite?.companyName || "FlowForge"}</strong>.</p>
          <p className="invite-email-label">Account: <strong>{invite?.email}</strong></p>
        </div>

        {error && <div className="sa-error-box"><span>⚠️</span> {error}</div>}

        <form onSubmit={handleSubmit} className="sa-form">
          <div className="sa-field">
            <label className="sa-label">Full Name</label>
            <input className="sa-input" type="text" placeholder="Jane Smith"
              value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" />
          </div>
          <div className="sa-field">
            <label className="sa-label">Create Password</label>
            <div className="sa-input-wrap">
              <input className="sa-input" type={showPwd ? "text" : "password"}
                placeholder="At least 8 characters"
                value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" required />
              <button type="button" className="sa-pwd-toggle" onClick={() => setShowPwd(v => !v)}>
                {showPwd ? "🙈" : "👁"}
              </button>
            </div>
          </div>
          <div className="sa-field">
            <label className="sa-label">Confirm Password</label>
            <input className="sa-input" type="password" placeholder="Repeat password"
              value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
          </div>
          <button className="sa-submit-btn" type="submit" disabled={submitting}
            style={{ background: rc.grad }}>
            {submitting ? <span className="sa-spinner" /> : "🎉 Create My Account"}
          </button>
        </form>

        <p className="sa-footer-note">
          By accepting this invite you agree to use FlowForge in accordance with your company's policies.
        </p>
      </div>
    </div>
  );
}
