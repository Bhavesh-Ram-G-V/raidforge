import React from "react";
import { useStudio } from "../context/StudioContext";

export default function ProPaywallModal() {
  const { paywallOpen, setPaywallOpen, toggleSubscription } = useStudio();
  if (!paywallOpen) return null;

  return (
    <div className="modal-overlay" onClick={() => setPaywallOpen(false)}>
      <div className="clash-modal" onClick={(e) => e.stopPropagation()}>
        <div className="clash-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 24 }}>👑</span>
            <div>
              <h3>Unlock Pro Commander</h3>
              <p>Background Village Automation &amp; Crash Auto-Resume</p>
            </div>
          </div>
          <button className="clash-close-btn" onClick={() => setPaywallOpen(false)}>✕</button>
        </div>

        <div className="clash-modal-body">
          <div className="paywall-badge-row">
            <span className="paywall-perk">✓ Background Worker Execution while Offline</span>
            <span className="paywall-perk">✓ Crash-Proof PostgreSQL Checkpointing</span>
            <span className="paywall-perk">✓ Auto-Resume at Exact Interrupted Step</span>
            <span className="paywall-perk">✓ Hard Zero-Gem-Spend Lock Guardrail</span>
          </div>
          <p className="paywall-note">
            Free Commanders can design and inspect workflows, but running background automation requires an active <strong>Pro Commander</strong> subscription.
          </p>
        </div>

        <div className="clash-modal-footer">
          <button className="clash-btn clash-btn-stone" onClick={() => setPaywallOpen(false)}>
            Stay Free
          </button>
          <button className="clash-btn clash-btn-pro" onClick={() => toggleSubscription(true)}>
            👑 Activate Pro Commander (Local Unlock)
          </button>
        </div>
      </div>
    </div>
  );
}
