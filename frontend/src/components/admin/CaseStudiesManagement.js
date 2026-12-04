import React, { useState } from "react";

export default function CaseStudiesManagement({ caseStudies: propStudies, onSave, publishing }) {
  const [caseStudies, setCaseStudies] = useState(propStudies?.studies || propStudies || [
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
  ]);
  const [saved, setSaved] = useState(false);

  const handleUpdate = (index, field, value) => {
    const next = [...caseStudies];
    next[index][field] = value;
    setCaseStudies(next);
  };

  const handleAdd = () => {
    setCaseStudies([
      ...caseStudies,
      {
        industry: "HEALTHCARE & PHARMA",
        title: "HIPAA-Compliant Patient Data Workflows",
        summary: "Automating electronic health records intake and encrypted HL7 node dispatches across 12 regional hospital networks.",
        timeSaved: "85%",
        annualSavings: "$300K",
      },
    ]);
  };

  const handleDelete = (index) => {
    setCaseStudies(caseStudies.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    await onSave({ case_studies: caseStudies });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Case Studies & Impact Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage customer success stories, ROI statistics, and enterprise testimonials.
          </p>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            type="button"
            onClick={handleAdd}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 18px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            + Add Case Study
          </button>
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
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {caseStudies.map((cs, idx) => (
          <div key={idx} className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "#10b981" }}>CASE STUDY #{idx + 1}</span>
              <button
                type="button"
                onClick={() => handleDelete(idx)}
                style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 14 }}
              >
                🗑 Delete
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16 }}>
              <div>
                <label className="sad-field-label">Industry Tag</label>
                <input
                  className="sad-field-input"
                  value={cs.industry}
                  onChange={(e) => handleUpdate(idx, "industry", e.target.value)}
                  style={{ marginTop: 4 }}
                />
              </div>
              <div>
                <label className="sad-field-label">Story Title</label>
                <input
                  className="sad-field-input"
                  value={cs.title}
                  onChange={(e) => handleUpdate(idx, "title", e.target.value)}
                  style={{ marginTop: 4, fontWeight: 600 }}
                />
              </div>
            </div>

            <div>
              <label className="sad-field-label">Executive Summary</label>
              <textarea
                className="sad-field-input"
                rows={2}
                value={cs.summary}
                onChange={(e) => handleUpdate(idx, "summary", e.target.value)}
                style={{ marginTop: 4 }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label className="sad-field-label">Time Saved / Efficiency Metric</label>
                <input
                  className="sad-field-input"
                  value={cs.timeSaved}
                  onChange={(e) => handleUpdate(idx, "timeSaved", e.target.value)}
                  style={{ marginTop: 4 }}
                />
              </div>
              <div>
                <label className="sad-field-label">Annual Savings / Scale Metric</label>
                <input
                  className="sad-field-input"
                  value={cs.annualSavings}
                  onChange={(e) => handleUpdate(idx, "annualSavings", e.target.value)}
                  style={{ marginTop: 4 }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
