import React, { useState } from "react";

export default function ServicesManagement({ servicesInfo, onSave, publishing }) {
  const [services, setServices] = useState(servicesInfo?.services || servicesInfo || [
    { icon: "🎨", title: "Visual Node Graph Engine", desc: "Drag-and-drop node graph canvas for building complex branching logic, loops, and conditional filters." },
    { icon: "🤖", title: "AI Assistant & LLM Agents", desc: "Native integration with Google Gemini, Gemma, and OpenAI models for intelligent content generation." },
    { icon: "🔑", title: "BYOA OAuth Credentials", desc: "Connect Google Workspace, Google Calendar, LinkedIn, and Facebook with your own developer app keys." },
    { icon: "⚡", title: "Instant Webhooks", desc: "Trigger workflows dynamically from external HTTP webhooks, Stripe events, or GitHub webhooks." },
    { icon: "⏰", title: "Cron & Schedule Pollers", desc: "Run background polling scripts, scheduled data extractions, and automated daily email reports." },
    { icon: "🛡️", title: "Enterprise Multi-Tenancy", desc: "Role-based access control (Super Admin, Admin, User) with audit logging and tenant isolation." },
  ]);
  const [saved, setSaved] = useState(false);

  const handleUpdateService = (index, field, value) => {
    const next = [...services];
    next[index][field] = value;
    setServices(next);
  };

  const handleAddService = () => {
    setServices([...services, { icon: "✨", title: "New Enterprise Solution", desc: "Describe the technical capabilities and enterprise value of this new offering." }]);
  };

  const handleDeleteService = (index) => {
    setServices(services.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    await onSave({ services_info: { services } });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Services & Solutions Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage the service offerings and technical features displayed on your website.
          </p>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            type="button"
            onClick={handleAddService}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 18px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            + Add Service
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 20 }}>
        {services.map((s, idx) => (
          <div key={idx} className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  type="text"
                  value={s.icon}
                  onChange={(e) => handleUpdateService(idx, "icon", e.target.value)}
                  style={{ width: 44, textAlign: "center", fontSize: 18, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, color: "#fff", padding: 4 }}
                />
                <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>CARD #{idx + 1}</span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteService(idx)}
                style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 14 }}
              >
                🗑 Remove
              </button>
            </div>

            <div>
              <label className="sad-field-label">Service Title</label>
              <input
                className="sad-field-input"
                value={s.title}
                onChange={(e) => handleUpdateService(idx, "title", e.target.value)}
                style={{ marginTop: 4, fontWeight: 600 }}
              />
            </div>

            <div>
              <label className="sad-field-label">Description & Business Value</label>
              <textarea
                className="sad-field-input"
                rows={2}
                value={s.desc}
                onChange={(e) => handleUpdateService(idx, "desc", e.target.value)}
                style={{ marginTop: 4, fontSize: 13 }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
