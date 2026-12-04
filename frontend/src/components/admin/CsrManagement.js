import React, { useState } from "react";

export default function CsrManagement({ csrInfo, onSave, publishing }) {
  const [projects, setProjects]             = useState(csrInfo?.totalProjects || 14);
  const [communities, setCommunities]       = useState(csrInfo?.communitiesReached || 25000);
  const [co2Reduced, setCo2Reduced]         = useState(csrInfo?.co2ReducedTons || 1250);
  const [greenJobs, setGreenJobs]           = useState(csrInfo?.greenJobs || 85);
  const [sdgs, setSdgs]                     = useState(csrInfo?.sdgGoals || ["Climate Action", "Quality Education", "Decent Work"]);
  const [saved, setSaved]                   = useState(false);

  const handleSaveCsr = async () => {
    await onSave({
      csr_info: {
        totalProjects: parseInt(projects),
        communitiesReached: parseInt(communities),
        co2ReducedTons: parseInt(co2Reduced),
        greenJobs: parseInt(greenJobs),
        sdgGoals: sdgs,
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Title & Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            CSR & ESG Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage CSR initiatives, ESG impact, SDG alignment, gallery, and reports.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="sad-modal-cancel"
            style={{ padding: "9px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600 }}
            onClick={() => window.open("/csr", "_blank")}
          >
            🌐 Preview Website
          </button>
          <button
            type="button"
            onClick={handleSaveCsr}
            disabled={publishing}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 22px", background: "linear-gradient(135deg, #059669, #10b981)" }}
          >
            {publishing ? "Publishing…" : saved ? "✓ CSR Published!" : "Publish Changes →"}
          </button>
        </div>
      </div>

      {/* Action Buttons Row (Add Initiative, Manage SDGs, Update Charts, Manage Gallery) */}
      <div style={{ display: "flex", gap: 10 }}>
        <button
          type="button"
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(16,185,129,0.3)",
            background: "rgba(16,185,129,0.1)", color: "#10b981", fontWeight: 600, fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          ➕ Add Initiative
        </button>

        <button
          type="button"
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(245,158,11,0.3)",
            background: "rgba(245,158,11,0.1)", color: "#f59e0b", fontWeight: 600, fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          🎯 Manage SDGs
        </button>

        <button
          type="button"
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(59,130,246,0.3)",
            background: "rgba(59,130,246,0.1)", color: "#3b82f6", fontWeight: 600, fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          📊 Update Charts
        </button>

        <button
          type="button"
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(139,92,246,0.3)",
            background: "rgba(139,92,246,0.1)", color: "#8b5cf6", fontWeight: 600, fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          🖼️ Manage Gallery
        </button>
      </div>

      {/* Stat Cards Grid (6 Stat Cards matching Screenshot 2) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(16,185,129,0.15)", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            🛡️
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>TOTAL CSR PROJECTS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{projects}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(245,158,11,0.15)", color: "#f59e0b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            👥
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>COMMUNITIES REACHED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{communities.toLocaleString()}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(59,130,246,0.15)", color: "#3b82f6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            🏭
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>CO₂ REDUCED (TONS)</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{co2Reduced.toLocaleString()}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(16,185,129,0.15)", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            🍃
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>GREEN JOBS CREATED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{greenJobs}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(139,92,246,0.15)", color: "#8b5cf6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            ☑️
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>ACTIVE INITIATIVES</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{projects}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(236,72,153,0.15)", color: "#ec4899", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            📄
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>PUBLISHED REPORTS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>4</div>
          </div>
        </div>

      </div>

      {/* Metric Editors */}
      <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>ESG Impact Metrics Editor</h4>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 16 }}>
          <div>
            <label className="sad-field-label">Total Projects</label>
            <input type="number" className="sad-field-input" value={projects} onChange={(e) => setProjects(e.target.value)} style={{ marginTop: 6 }} />
          </div>

          <div>
            <label className="sad-field-label">Communities Reached</label>
            <input type="number" className="sad-field-input" value={communities} onChange={(e) => setCommunities(e.target.value)} style={{ marginTop: 6 }} />
          </div>

          <div>
            <label className="sad-field-label">CO₂ Reduced (Tons)</label>
            <input type="number" className="sad-field-input" value={co2Reduced} onChange={(e) => setCo2Reduced(e.target.value)} style={{ marginTop: 6 }} />
          </div>

          <div>
            <label className="sad-field-label">Green Jobs</label>
            <input type="number" className="sad-field-input" value={greenJobs} onChange={(e) => setGreenJobs(e.target.value)} style={{ marginTop: 6 }} />
          </div>
        </div>
      </div>

      {/* Impact Over Time Chart Card */}
      <div className="sad-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Impact Over Time Chart</h4>
          <span style={{ color: "#3b82f6", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>✏️ Edit Data</span>
        </div>
        <div style={{ background: "rgba(255,255,255,0.02)", border: "1px dashed rgba(255,255,255,0.1)", borderRadius: 8, padding: 30, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
          📊 [ESG Sustainability Impact Visualizer: 2,600+ Metric Tons Offsetting Progress Tracked Across 2024-2026]
        </div>
      </div>
    </div>
  );
}
