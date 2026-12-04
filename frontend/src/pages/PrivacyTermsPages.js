import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";

const API = process.env.REACT_APP_API_URL || "/api";

export function PrivacyPolicyPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetch(`${API}/site/public`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => {});
  }, []);

  const privacyText = data?.settings?.privacy_policy || `## Privacy Policy

Last updated: August 5, 2026

At FlowForge, accessible from https://flowforge.io, one of our main priorities is the privacy of our visitors and users. This Privacy Policy document contains types of information that is collected and recorded by FlowForge and how we use it.

### Information We Collect
- Account registration data (Name, Email Address, Company Name)
- OAuth credentials for visual workflow node integrations (Encrypted at rest using AES-256-GCM)
- System telemetry and execution logs for audit and security debugging

### How We Use Your Information
- Provide, operate, and maintain our enterprise workflow platform
- Improve, personalize, and expand our platform capabilities
- Prevent fraud and enforce workspace security controls`;

  return (
    <div style={{ background: "#06090e", color: "#e2e8f0", minHeight: "100vh", padding: "40px 20px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: 800, margin: "0 auto", background: "#0b0f19", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 40 }}>
        <Link to="/" style={{ color: "#10b981", textDecoration: "none", fontSize: 14, fontWeight: 600, display: "inline-block", marginBottom: 20 }}>
          ← Back to FlowForge Home
        </Link>
        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: 15, color: "#cbd5e1" }}>
          {privacyText}
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetch(`${API}/site/public`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => {});
  }, []);

  const termsText = data?.settings?.terms_of_service || `## Terms of Service

Last updated: August 5, 2026

Welcome to FlowForge! These Terms of Service outline the rules and regulations for the use of FlowForge Website and Services.

### 1. Acceptance of Terms
By accessing or using FlowForge, you agree to be bound by these Terms. If you disagree with any part of the terms, you may not access our services.

### 2. Enterprise Accounts & Workspaces
- Tenants are responsible for maintaining account security and API tokens.
- Unlawful workflow execution or denial-of-service triggers are strictly prohibited.`;

  return (
    <div style={{ background: "#06090e", color: "#e2e8f0", minHeight: "100vh", padding: "40px 20px", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: 800, margin: "0 auto", background: "#0b0f19", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 40 }}>
        <Link to="/" style={{ color: "#10b981", textDecoration: "none", fontSize: 14, fontWeight: 600, display: "inline-block", marginBottom: 20 }}>
          ← Back to FlowForge Home
        </Link>
        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: 15, color: "#cbd5e1" }}>
          {termsText}
        </div>
      </div>
    </div>
  );
}
