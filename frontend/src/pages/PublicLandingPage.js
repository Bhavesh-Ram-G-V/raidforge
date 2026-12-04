import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const API = process.env.REACT_APP_API_URL || "/api";

export default function PublicLandingPage() {
  const { user, isUser, login } = useAuth();
  const navigate = useNavigate();
  const [siteData, setSiteData]     = useState(null);
  const [loading, setLoading]       = useState(true);
  const [contactSent, setContactSent] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactMsg, setContactMsg]   = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("platform_auth");
    if (status === "success") {
      const token = params.get("token");
      const role  = params.get("role");
      if (token) {
        login(token);
        if (role === "super_admin") {
          navigate("/super-admin", { replace: true });
          return;
        } else if (role === "admin") {
          navigate("/admin/dashboard", { replace: true });
          return;
        } else {
          navigate("/app", { replace: true });
          return;
        }
      }
    }
  }, [login, navigate]);

  useEffect(() => {
    fetch(`${API}/site/public`)
      .then((r) => r.json())
      .then((d) => {
        setSiteData(d);
        if (d.settings?.theme) {
          const root = document.documentElement;
          if (d.settings.theme.primaryColor) root.style.setProperty("--primary-color", d.settings.theme.primaryColor);
          if (d.settings.theme.accentColor)  root.style.setProperty("--accent-color", d.settings.theme.accentColor);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const [sendingContact, setSendingContact] = useState(false);
  const [contactError, setContactError]     = useState("");

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setContactError("");
    setSendingContact(true);
    try {
      const res = await fetch(`${API}/site/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          subject: "Website Enquiry",
          message: contactMsg,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit enquiry");
      setContactSent(true);
    } catch (err) {
      setContactError(err.message);
    } finally {
      setSendingContact(false);
    }
  };

  const theme        = siteData?.settings?.theme || {};
  const primary      = theme.primaryColor || "#059669";
  const accent       = theme.accentColor  || "#10b981";
  const contact      = siteData?.settings?.contact_info || { email: "support@flowforge.io", phone: "+1 (800) 555-0199", responseRate: "99%", officeLocations: [] };
  const csr          = siteData?.settings?.csr_info || { totalProjects: 14, communitiesReached: 25000, co2ReducedTons: 1250, greenJobs: 85 };
  const homeHero     = siteData?.settings?.home_hero || {};
  const aboutUs      = siteData?.settings?.about_us || {};
  const servicesList = siteData?.settings?.services_info?.services || siteData?.settings?.services_info || [
    { icon: "🎨", title: "Visual Node Graph Engine", desc: "Drag-and-drop node graph canvas for building complex branching logic, loops, and conditional filters." },
    { icon: "🤖", title: "AI Assistant & LLM Agents", desc: "Native integration with Google Gemini, Gemma, and OpenAI models for intelligent content generation." },
    { icon: "🔑", title: "BYOA OAuth Credentials", desc: "Connect Google Workspace, Google Calendar, LinkedIn, and Facebook with your own developer app keys." },
    { icon: "⚡", title: "Instant Webhooks", desc: "Trigger workflows dynamically from external HTTP webhooks, Stripe events, or GitHub webhooks." },
    { icon: "⏰", title: "Cron & Schedule Pollers", desc: "Run background polling scripts, scheduled data extractions, and automated daily email reports." },
    { icon: "🛡️", title: "Enterprise Multi-Tenancy", desc: "Role-based access control (Super Admin, Admin, User) with audit logging and tenant isolation." },
  ];
  const caseList     = siteData?.settings?.case_studies?.studies || siteData?.settings?.case_studies || [
    {
      industry: "FINTECH & BANKING",
      title: "Automating 50,000 Daily Compliance Reports",
      summary: "How a global fintech institution eliminated manual spreadsheet auditing by linking PostgreSQL databases directly to automated email pollers and Gemini summary agents.",
      timeSaved: "94%",
      annualSavings: "$450K",
    },
    {
      industry: "E-COMMERCE & LOGISTICS",
      title: "Real-Time Inventory & Order Syncing",
      summary: "Scaling multi-warehouse order routing through high-throughput webhooks and Google Sheets tracker synchronization with zero latency.",
      timeSaved: "0ms Order Lag",
      annualSavings: "12M+ Items Tracked",
    },
  ];
  const articles     = siteData?.articles || [];

  return (
    <div style={{ background: "#06090e", color: "#e2e8f0", fontFamily: theme.fontFamily || "Inter, sans-serif", minHeight: "100vh", lineHeight: 1.6 }}>
      
      {/* ── Navbar Header ── */}
      <header style={{
        position: "sticky", top: 0, zIndex: 1000,
        background: "rgba(6,9,14,0.85)", backdropFilter: "blur(12px)",
        borderBottom: "1px solid rgba(255,255,255,0.08)", padding: "0 40px", height: 72,
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: `linear-gradient(135deg, ${primary}, ${accent})`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 20 }}>
            ⚡
          </div>
          <span style={{ fontWeight: 800, fontSize: 22, color: "#fff", letterSpacing: "-0.5px" }}>
            FlowForge
          </span>
        </div>

        {/* Links */}
        <nav style={{ display: "flex", gap: 28, alignItems: "center", fontSize: 14, fontWeight: 500 }}>
          <a href="#about" style={{ color: "#cbd5e1", textDecoration: "none" }}>About Us</a>
          <a href="#services" style={{ color: "#cbd5e1", textDecoration: "none" }}>Services</a>
          <a href="#case_studies" style={{ color: "#cbd5e1", textDecoration: "none" }}>Case Studies</a>
          <a href="#knowledge_hub" style={{ color: "#cbd5e1", textDecoration: "none" }}>Knowledge Hub</a>
          <a href="#csr" style={{ color: "#cbd5e1", textDecoration: "none" }}>CSR & ESG</a>
          <a href="#contact" style={{ color: "#cbd5e1", textDecoration: "none" }}>Contact</a>
        </nav>

        {/* Action Button */}
        <div>
          <Link
            to="/login"
            style={{
              padding: "10px 24px", borderRadius: 8, textDecoration: "none",
              background: `linear-gradient(135deg, ${primary}, ${accent})`,
              color: "#fff", fontWeight: 700, fontSize: 14, display: "inline-block",
            }}
          >
            Sign In →
          </Link>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <section style={{ padding: "100px 40px 80px", maxWidth: 1200, margin: "0 auto", textAlign: "center" }}>
        <div style={{ display: "inline-block", padding: "6px 16px", borderRadius: 20, background: `${primary}20`, color: accent, fontWeight: 700, fontSize: 13, marginBottom: 24, border: `1px solid ${primary}40` }}>
          {homeHero.heroBadge || "🚀 Next-Generation Enterprise Workflow Automation"}
        </div>
        <h1 style={{ fontSize: 54, fontWeight: 800, color: "#fff", lineHeight: 1.15, letterSpacing: "-1.5px", maxWidth: 900, margin: "0 auto 24px" }}>
          {homeHero.heroTitle || "Visual Workflow Engine & AI Autonomous Agents for Modern Teams"}
        </h1>
        <p style={{ fontSize: 18, color: "#94a3b8", maxWidth: 740, margin: "0 auto 40px", lineHeight: 1.6 }}>
          {homeHero.heroSub || "FlowForge empowers businesses to design, automate, and orchestrate complex cross-platform workflows, Google AI agents, and enterprise webhooks visually without boilerplate code."}
        </p>

        <div style={{ display: "flex", gap: 16, justifyContent: "center", marginBottom: 60 }}>
          <Link
            to="/login"
            style={{
              padding: "14px 34px", borderRadius: 10, textDecoration: "none",
              background: `linear-gradient(135deg, ${primary}, ${accent})`,
              color: "#fff", fontWeight: 700, fontSize: 16, boxShadow: `0 8px 24px ${primary}40`,
            }}
          >
            {homeHero.ctaPrimary || "Get Started Free →"}
          </Link>
          <a
            href="#services"
            style={{
              padding: "14px 28px", borderRadius: 10, textDecoration: "none",
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)",
              color: "#e2e8f0", fontWeight: 600, fontSize: 16,
            }}
          >
            {homeHero.ctaSecondary || "Explore Solutions"}
          </a>
        </div>

        {/* Stats Strip */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20, background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", padding: 28, borderRadius: 16 }}>
          <div>
            <div style={{ fontSize: 32, fontWeight: 800, color: "#fff" }}>{homeHero.stats?.workflowsExec || "10M+"}</div>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>Workflows Executed</div>
          </div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 800, color: accent }}>{homeHero.stats?.uptimeSla || "99.99%"}</div>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>Uptime SLA</div>
          </div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 800, color: "#fff" }}>{homeHero.stats?.nodePlugins || "50+"}</div>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>Enterprise Node Plugins</div>
          </div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 800, color: primary }}>24/7</div>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>Automated Polling Queue</div>
          </div>
        </div>
      </section>

      {/* ── About Us Section ── */}
      <section id="about" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}>
          <div>
            <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>{aboutUs.title || "About FlowForge"}</span>
            <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "12px 0 20px" }}>
              {aboutUs.subtitle || "Empowering Teams to Build at the Speed of Thought"}
            </h2>
            <p style={{ color: "#94a3b8", fontSize: 16, lineHeight: 1.7, marginBottom: 16 }}>
              {aboutUs.story || "Founded with the mission to eradicate repetitive manual operational overhead, FlowForge bridges human decision-making with high-throughput visual workflow execution."}
            </p>
            <p style={{ color: "#94a3b8", fontSize: 16, lineHeight: 1.7, marginBottom: 24 }}>
              {aboutUs.mission || "Our platform combines node-based graphical DAG builders, distributed task queues, and Bring-Your-Own-App (BYOA) encrypted OAuth credentials to deliver bank-grade security and reliability."}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={{ background: "rgba(255,255,255,0.03)", padding: 16, borderRadius: 10, border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 20, marginBottom: 6 }}>🔒 Security First</div>
                <div style={{ fontSize: 13, color: "#64748b" }}>AES-256-GCM encryption for all OAuth app tokens and credentials.</div>
              </div>
              <div style={{ background: "rgba(255,255,255,0.03)", padding: 16, borderRadius: 10, border: "1px solid rgba(255,255,255,0.08)" }}>
                <div style={{ fontSize: 20, marginBottom: 6 }}>🌐 Multi-Tenant</div>
                <div style={{ fontSize: 13, color: "#64748b" }}>Isolated workspaces for companies, teams, and administrative roles.</div>
              </div>
            </div>
          </div>

          <div style={{ background: "linear-gradient(135deg, rgba(5,150,105,0.15), rgba(16,185,129,0.05))", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 20, padding: 40 }}>
            <h3 style={{ color: "#fff", margin: "0 0 16px", fontSize: 22 }}>How It Drives Value for Your Company</h3>
            <ul style={{ paddingLeft: 20, color: "#cbd5e1", fontSize: 15, lineHeight: 2 }}>
              <li><strong>Cut Operational Costs by 70%</strong> by automating data entry and synchronization.</li>
              <li><strong>Zero API Maintenance Overhead</strong> with automated OAuth token refresh cycles.</li>
              <li><strong>Instant AI Integration</strong> connecting Gemini and LLM agents to your internal databases.</li>
              <li><strong>Complete Auditability</strong> tracking every trigger event and execution output in real time.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ── Services & Solutions Section ── */}
      <section id="services" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 60 }}>
          <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>Services & Solutions</span>
          <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "12px 0 16px" }}>Everything You Need to Automate Everything</h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
          {servicesList.map((s, idx) => (
            <div key={idx} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", padding: 28, borderRadius: 14 }}>
              <div style={{ fontSize: 32, marginBottom: 14 }}>{s.icon || "⚡"}</div>
              <h3 style={{ color: "#fff", margin: "0 0 10px", fontSize: 18 }}>{s.title}</h3>
              <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1.6, margin: 0 }}>{s.desc || s.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Case Studies Section ── */}
      <section id="case_studies" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 50 }}>
          <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>Case Studies & Impact</span>
          <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "12px 0 16px" }}>Trusted by Forward-Thinking Enterprise Teams</h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
          {caseList.map((c, idx) => (
            <div key={idx} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", padding: 32, borderRadius: 16 }}>
              <div style={{ color: primary, fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{c.industry || c.company}</div>
              <h3 style={{ color: "#fff", margin: "0 0 12px", fontSize: 20 }}>{c.title}</h3>
              <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: 1.6 }}>{c.summary || c.impact}</p>
              <div style={{ marginTop: 20, display: "flex", gap: 24 }}>
                {c.timeSaved && <div><strong style={{ color: "#fff", fontSize: 20 }}>{c.timeSaved}</strong> <div style={{ fontSize: 12, color: "#64748b" }}>Time Saved</div></div>}
                {c.annualSavings && <div><strong style={{ color: accent, fontSize: 20 }}>{c.annualSavings}</strong> <div style={{ fontSize: 12, color: "#64748b" }}>Annual Savings</div></div>}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Knowledge Hub Blog Section ── */}
      <section id="knowledge_hub" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 40 }}>
          <div>
            <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>Knowledge Hub</span>
            <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "8px 0 0" }}>Latest Insights & Guides</h2>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
          {articles.length === 0 ? (
            <div style={{ gridColumn: "span 3", textAlign: "center", color: "#64748b", padding: 40 }}>Loading articles…</div>
          ) : (
            articles.map((art) => (
              <div key={art.id} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 24, display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: primary, background: `${primary}20`, padding: "3px 10px", borderRadius: 12, width: "fit-content", marginBottom: 12, textTransform: "uppercase" }}>
                  {art.category}
                </span>
                <h3 style={{ color: "#fff", margin: "0 0 10px", fontSize: 18 }}>{art.title}</h3>
                <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.6, flex: 1, margin: "0 0 16px" }}>{art.content}</p>
                <div style={{ fontSize: 12, color: "#64748b", display: "flex", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 12 }}>
                  <span>By {art.author}</span>
                  <span>👁️ {art.views?.toLocaleString()}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* ── CSR & ESG Sustainability Section ── */}
      <section id="csr" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}>
          <div>
            <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>CSR & ESG Commitment</span>
            <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "12px 0 20px" }}>Green Computing & Sustainable Engineering</h2>
            <p style={{ color: "#94a3b8", fontSize: 16, lineHeight: 1.7, marginBottom: 24 }}>
              FlowForge is committed to environmental sustainability. By optimizing computational graph execution and utilizing energy-efficient cloud instances, we reduce carbon footprint across global data centers.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: accent }}>{csr.co2ReducedTons?.toLocaleString()} Tons</div>
                <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 4 }}>CO₂ Emissions Reduced</div>
              </div>
              <div style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 28, fontWeight: 800, color: accent }}>{csr.communitiesReached?.toLocaleString()}</div>
                <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 4 }}>Communities Empowered</div>
              </div>
            </div>
          </div>

          <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 20, padding: 32 }}>
            <h3 style={{ color: "#fff", margin: "0 0 16px", fontSize: 20 }}>UN Sustainable Development Goals (SDGs)</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {(csr.sdgGoals || ["Climate Action", "Quality Education", "Decent Work"]).map((goal, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "rgba(255,255,255,0.03)", borderRadius: 8 }}>
                  <span style={{ fontSize: 18 }}>💚</span>
                  <span style={{ fontWeight: 600, color: "#fff", fontSize: 14 }}>{goal}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Contact Section ── */}
      <section id="contact" style={{ padding: "80px 40px", maxWidth: 1200, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60 }}>
          <div>
            <span style={{ color: accent, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: 1 }}>Contact Us</span>
            <h2 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: "12px 0 16px" }}>Get in Touch With Our Team</h2>
            <p style={{ color: "#94a3b8", fontSize: 16, lineHeight: 1.6, marginBottom: 30 }}>
              Have questions about enterprise deployment, custom node integrations, or pricing? Send us a message and our solution architects will reach out within 2 hours.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: `${primary}20`, color: accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>📧</div>
                <div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>Support Email</div>
                  <div style={{ fontWeight: 600, color: "#fff", fontSize: 15 }}>{contact.email}</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: `${primary}20`, color: accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>📞</div>
                <div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>Direct Phone</div>
                  <div style={{ fontWeight: 600, color: "#fff", fontSize: 15 }}>{contact.phone}</div>
                </div>
              </div>
            </div>
          </div>

          <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)", padding: 36, borderRadius: 16 }}>
            {contactSent ? (
              <div style={{ textAlign: "center", padding: "40px 0" }}>
                <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
                <h3 style={{ color: "#fff", margin: "0 0 8px" }}>Message Sent Successfully</h3>
                <p style={{ color: "#94a3b8", fontSize: 14 }}>Thank you {contactName}! Our technical team will get back to you shortly.</p>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {contactError && (
                  <div style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", padding: "10px 14px", borderRadius: 8, fontSize: 13 }}>
                    ⚠️ {contactError}
                  </div>
                )}
                <div>
                  <label className="sad-field-label">Your Full Name</label>
                  <input className="sad-field-input" required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Jane Doe" style={{ marginTop: 6 }} />
                </div>
                <div>
                  <label className="sad-field-label">Work Email</label>
                  <input className="sad-field-input" type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="jane@company.com" style={{ marginTop: 6 }} />
                </div>
                <div>
                  <label className="sad-field-label">Message / Enquiry</label>
                  <textarea className="sad-field-input" rows={4} required value={contactMsg} onChange={(e) => setContactMsg(e.target.value)} placeholder="How can we help your team?" style={{ marginTop: 6 }} />
                </div>
                <button
                  type="submit"
                  disabled={sendingContact}
                  style={{
                    padding: "12px 24px", borderRadius: 8, border: "none",
                    background: `linear-gradient(135deg, ${primary}, ${accent})`,
                    color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", marginTop: 8,
                    opacity: sendingContact ? 0.7 : 1,
                  }}
                >
                  {sendingContact ? "Sending Enquiry…" : "Send Message →"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{ borderTop: "1px solid rgba(255,255,255,0.08)", background: "#040609", padding: "40px 40px 30px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: primary, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14 }}>⚡</div>
            <span style={{ fontWeight: 700, color: "#fff", fontSize: 16 }}>FlowForge Platform</span>
          </div>

          <div style={{ display: "flex", gap: 24, fontSize: 13, color: "#94a3b8" }}>
            <Link to="/privacy-policy" style={{ color: "#94a3b8", textDecoration: "none" }}>Privacy Policy</Link>
            <Link to="/terms" style={{ color: "#94a3b8", textDecoration: "none" }}>Terms of Service</Link>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" style={{ color: "#94a3b8", textDecoration: "none" }}>Sitemap.xml</a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" style={{ color: "#94a3b8", textDecoration: "none" }}>Robots.txt</a>
          </div>

          <div style={{ fontSize: 12, color: "#64748b" }}>
            © {new Date().getFullYear()} FlowForge Enterprise Inc. All rights reserved.
          </div>
        </div>
      </footer>

    </div>
  );
}
