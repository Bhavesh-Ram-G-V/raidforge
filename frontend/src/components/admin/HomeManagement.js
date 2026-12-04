import React, { useState } from "react";

export default function HomeManagement({ homeHero, onSave, publishing }) {
  const [heroBadge, setHeroBadge]     = useState(homeHero?.heroBadge || "🚀 Next-Generation Enterprise Workflow Automation");
  const [heroTitle, setHeroTitle]     = useState(homeHero?.heroTitle || "Visual Workflow Engine & AI Autonomous Agents for Modern Teams");
  const [heroSub, setHeroSub]         = useState(homeHero?.heroSub || "FlowForge empowers businesses to design, automate, and orchestrate complex cross-platform workflows, Google AI agents, and enterprise webhooks visually without boilerplate code.");
  const [ctaPrimary, setCtaPrimary]   = useState(homeHero?.ctaPrimary || "Get Started Free →");
  const [ctaSecondary, setCtaSec]     = useState(homeHero?.ctaSecondary || "Explore Solutions");
  const [workflowsExec, setWorkflows] = useState(homeHero?.stats?.workflowsExec || "10M+");
  const [uptimeSla, setUptime]        = useState(homeHero?.stats?.uptimeSla || "99.99%");
  const [nodePlugins, setPlugins]     = useState(homeHero?.stats?.nodePlugins || "50+");
  const [saved, setSaved]             = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSave({
      home_hero: { heroBadge, heroTitle, heroSub, ctaPrimary, ctaSecondary, stats: { workflowsExec, uptimeSla, nodePlugins } },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Home Section & Hero Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Edit hero title, subtitle, call-to-action buttons, and stat highlights.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={publishing}
          className="sa-submit-btn"
          style={{ width: "auto", padding: "10px 24px", background: "linear-gradient(135deg, #059669, #10b981)" }}
        >
          {publishing ? "Publishing…" : saved ? "✅ Published!" : "Publish Changes →"}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 24 }}>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          
          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 14px", fontSize: 15 }}>Hero Content</h4>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="sad-field-label">Top Highlight Badge</label>
                <input className="sad-field-input" value={heroBadge} onChange={(e) => setHeroBadge(e.target.value)} style={{ marginTop: 4 }} />
              </div>
              <div>
                <label className="sad-field-label">Main Hero Title / Headline</label>
                <textarea className="sad-field-input" rows={2} value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} style={{ marginTop: 4, fontWeight: 700 }} />
              </div>
              <div>
                <label className="sad-field-label">Hero Subtitle / Description</label>
                <textarea className="sad-field-input" rows={3} value={heroSub} onChange={(e) => setHeroSub(e.target.value)} style={{ marginTop: 4 }} />
              </div>
            </div>
          </div>

          <div className="sad-card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <label className="sad-field-label">Primary Call to Action Button</label>
              <input className="sad-field-input" value={ctaPrimary} onChange={(e) => setCtaPrimary(e.target.value)} style={{ marginTop: 4 }} />
            </div>
            <div>
              <label className="sad-field-label">Secondary Call to Action Button</label>
              <input className="sad-field-input" value={ctaSecondary} onChange={(e) => setCtaSec(e.target.value)} style={{ marginTop: 4 }} />
            </div>
          </div>

          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 14px", fontSize: 15 }}>Hero Stat Counters</h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
              <div>
                <label className="sad-field-label">Workflows Executed</label>
                <input className="sad-field-input" value={workflowsExec} onChange={(e) => setWorkflows(e.target.value)} style={{ marginTop: 4 }} />
              </div>
              <div>
                <label className="sad-field-label">Uptime SLA</label>
                <input className="sad-field-input" value={uptimeSla} onChange={(e) => setUptime(e.target.value)} style={{ marginTop: 4 }} />
              </div>
              <div>
                <label className="sad-field-label">Node Plugins Count</label>
                <input className="sad-field-input" value={nodePlugins} onChange={(e) => setPlugins(e.target.value)} style={{ marginTop: 4 }} />
              </div>
            </div>
          </div>

        </form>

        {/* Live Preview */}
        <div>
          <div className="sad-card" style={{ position: "sticky", top: 20 }}>
            <h4 style={{ color: "#e2e8f0", margin: "0 0 12px", fontSize: 14 }}>Hero Card Preview</h4>
            <div style={{ background: "#06090e", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 12, padding: 20, textAlign: "center" }}>
              <div style={{ fontSize: 11, color: "#10b981", fontWeight: 700, marginBottom: 8 }}>{heroBadge}</div>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: "#fff", margin: "0 0 8px", lineHeight: 1.3 }}>{heroTitle}</h3>
              <p style={{ fontSize: 12, color: "#94a3b8", margin: "0 0 16px" }}>{heroSub}</p>
              <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                <span style={{ background: "#059669", color: "#fff", padding: "6px 12px", borderRadius: 6, fontSize: 11, fontWeight: 700 }}>{ctaPrimary}</span>
                <span style={{ background: "rgba(255,255,255,0.06)", color: "#cbd5e1", padding: "6px 12px", borderRadius: 6, fontSize: 11 }}>{ctaSecondary}</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
