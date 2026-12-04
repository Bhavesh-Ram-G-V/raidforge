import React, { useState } from "react";

export default function AboutUsManagement({ aboutUs, onSave, publishing }) {
  const [title, setTitle]       = useState(aboutUs?.title || "About FlowForge");
  const [subtitle, setSubtitle] = useState(aboutUs?.subtitle || "Pioneering autonomous workflow orchestration and AI agent automation.");
  const [story, setStory]       = useState(aboutUs?.story || "Founded in 2024, FlowForge helps enterprise teams automate complex operational workflows with visual drag-and-drop node logic, seamless API integrations, and secure team collaboration.");
  const [mission, setMission]   = useState(aboutUs?.mission || "To democratize enterprise automation and empower modern teams to build robust workflow pipelines effortlessly.");
  
  const [customers, setCustomers]       = useState(aboutUs?.stats?.customers || "500+");
  const [workflowsRun, setWorkflowsRun] = useState(aboutUs?.stats?.workflowsRun || "100M+");
  const [countries, setCountries]       = useState(aboutUs?.stats?.countries || "40+");
  const [saved, setSaved]               = useState(false);

  const handleSaveAbout = async (e) => {
    if (e) e.preventDefault();
    if (onSave) {
      await onSave({
        about_us: {
          title, subtitle, story, mission,
          stats: { customers, workflowsRun, countries }
        }
      });
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Title & Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            About Us Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage every section of the About Us page and published story.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="sad-modal-cancel"
            style={{ padding: "9px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600 }}
            onClick={() => window.open("/about", "_blank")}
          >
            🌐 Preview Website
          </button>
          <button
            type="button"
            onClick={handleSaveAbout}
            disabled={publishing}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 22px", background: "linear-gradient(135deg, #059669, #10b981)" }}
          >
            {publishing ? "Publishing…" : saved ? "✓ About Published!" : "Publish to Live →"}
          </button>
        </div>
      </div>

      <form onSubmit={handleSaveAbout} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Company Information & Mission</h4>
          <div>
            <label className="sad-field-label">Page Title</label>
            <input className="sad-field-input" value={title} onChange={(e) => setTitle(e.target.value)} style={{ marginTop: 4 }} />
          </div>
          <div>
            <label className="sad-field-label">Page Subtitle</label>
            <input className="sad-field-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} style={{ marginTop: 4 }} />
          </div>
          <div>
            <label className="sad-field-label">Company Story</label>
            <textarea className="sad-field-input" rows={3} value={story} onChange={(e) => setStory(e.target.value)} style={{ marginTop: 4 }} />
          </div>
          <div>
            <label className="sad-field-label">Core Mission</label>
            <textarea className="sad-field-input" rows={2} value={mission} onChange={(e) => setMission(e.target.value)} style={{ marginTop: 4 }} />
          </div>
        </div>

        <div className="sad-card">
          <h4 style={{ color: "#e2e8f0", margin: "0 0 14px", fontSize: 15 }}>Key Performance Stats</h4>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
            <div>
              <label className="sad-field-label">Active Customers</label>
              <input className="sad-field-input" value={customers} onChange={(e) => setCustomers(e.target.value)} style={{ marginTop: 4 }} />
            </div>
            <div>
              <label className="sad-field-label">Workflows Run</label>
              <input className="sad-field-input" value={workflowsRun} onChange={(e) => setWorkflowsRun(e.target.value)} style={{ marginTop: 4 }} />
            </div>
            <div>
              <label className="sad-field-label">Countries Reached</label>
              <input className="sad-field-input" value={countries} onChange={(e) => setCountries(e.target.value)} style={{ marginTop: 4 }} />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
