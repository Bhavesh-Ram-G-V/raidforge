import React, { useState } from "react";

export default function ThemeSettings({ theme, siteSettings, onSave, publishing }) {
  const [primaryColor, setPrimaryColor] = useState(theme?.primaryColor || "#059669");
  const [accentColor, setAccentColor]   = useState(theme?.accentColor || "#10b981");
  const [mode, setMode]                 = useState(theme?.mode || "dark");
  const [fontFamily, setFontFamily]     = useState(theme?.fontFamily || "Inter");
  const [borderRadius, setBorderRadius] = useState(theme?.borderRadius || "8px");
  const [customCss, setCustomCss]       = useState(theme?.customCss || "");
  const [privacyPolicy, setPrivacyPolicy] = useState(siteSettings?.privacy_policy || "");
  const [termsOfService, setTermsOfService] = useState(siteSettings?.terms_of_service || "");
  const [saved, setSaved]               = useState(false);

  const presetPalettes = [
    { name: "Emerald", primary: "#059669", accent: "#10b981" },
    { name: "Indigo", primary: "#6366f1", accent: "#8b5cf6" },
    { name: "Ocean Blue", primary: "#2563eb", accent: "#3b82f6" },
    { name: "Amber Gold", primary: "#d97706", accent: "#f59e0b" },
    { name: "Rose Pink", primary: "#e11d48", accent: "#f43f5e" },
    { name: "Slate Modern", primary: "#475569", accent: "#64748b" },
  ];

  const handleApplyPreset = (p) => {
    setPrimaryColor(p.primary);
    setAccentColor(p.accent);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    await onSave({
      theme: {
        primaryColor,
        accentColor,
        mode,
        fontFamily,
        borderRadius,
        customCss,
      },
      privacy_policy: privacyPolicy,
      terms_of_service: termsOfService,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Top Banner */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Site Theme & Legal Policy Customizer
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Customize global brand colors, typography, privacy policy, and live UI tokens.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFormSubmit}
          disabled={publishing}
          className="sa-submit-btn"
          style={{ width: "auto", padding: "10px 24px", background: "linear-gradient(135deg, #059669, #10b981)" }}
        >
          {publishing ? "Publishing Changes…" : saved ? "✅ Published!" : "Publish Changes →"}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 24 }}>
        
        {/* Left Column: Color Palette & Typography Controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          
          {/* Preset Palettes */}
          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 12px", fontSize: 15 }}>Curated Theme Presets</h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
              {presetPalettes.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => handleApplyPreset(p)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: primaryColor === p.primary ? "2px solid #10b981" : "1px solid rgba(255,255,255,0.08)",
                    background: "rgba(255,255,255,0.02)",
                    color: "#fff",
                    textAlign: "left",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div style={{ width: 20, height: 20, borderRadius: "50%", background: `linear-gradient(135deg, ${p.primary}, ${p.accent})` }} />
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Color Selectors */}
          <div className="sad-card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <div>
              <label className="sad-field-label">Primary Brand Color</label>
              <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  style={{ width: 44, height: 38, borderRadius: 6, border: "none", cursor: "pointer", background: "none" }}
                />
                <input
                  type="text"
                  className="sad-field-input"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="sad-field-label">Accent Highlight Color</label>
              <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  style={{ width: 44, height: 38, borderRadius: 6, border: "none", cursor: "pointer", background: "none" }}
                />
                <input
                  type="text"
                  className="sad-field-input"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Typography & Mode */}
          <div className="sad-card" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
            <div>
              <label className="sad-field-label">Font Family</label>
              <select
                className="sad-field-input"
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                style={{ marginTop: 6 }}
              >
                <option value="Inter">Inter (Clean Modern)</option>
                <option value="Outfit">Outfit (Tech Bold)</option>
                <option value="Roboto">Roboto (Google Standard)</option>
                <option value="JetBrains Mono">JetBrains Mono (Code)</option>
                <option value="Playfair Display">Playfair Display (Editorial)</option>
              </select>
            </div>

            <div>
              <label className="sad-field-label">Color Mode</label>
              <select
                className="sad-field-input"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                style={{ marginTop: 6 }}
              >
                <option value="dark">Dark Theme (Default)</option>
                <option value="light">Light Theme</option>
                <option value="glass">Glassmorphism Dark</option>
              </select>
            </div>

            <div>
              <label className="sad-field-label">Button Border Radius</label>
              <select
                className="sad-field-input"
                value={borderRadius}
                onChange={(e) => setBorderRadius(e.target.value)}
                style={{ marginTop: 6 }}
              >
                <option value="4px">4px (Sharp)</option>
                <option value="8px">8px (Standard)</option>
                <option value="16px">16px (Rounded)</option>
                <option value="999px">999px (Pill Style)</option>
              </select>
            </div>
          </div>

          {/* Privacy Policy & Terms of Service Editors */}
          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 8px", fontSize: 15 }}>Privacy Policy Copy (`/privacy-policy`)</h4>
            <p style={{ color: "#94a3b8", fontSize: 12, margin: "0 0 12px" }}>
              Edit the legal Markdown copy displayed on your public privacy policy page.
            </p>
            <textarea
              className="sad-field-input"
              rows={4}
              value={privacyPolicy}
              onChange={(e) => setPrivacyPolicy(e.target.value)}
              placeholder="Privacy Policy text..."
              style={{ fontSize: 13, lineHeight: 1.5 }}
            />
          </div>

          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 8px", fontSize: 15 }}>Terms of Service Copy (`/terms`)</h4>
            <p style={{ color: "#94a3b8", fontSize: 12, margin: "0 0 12px" }}>
              Edit the legal Markdown copy displayed on your public terms page.
            </p>
            <textarea
              className="sad-field-input"
              rows={4}
              value={termsOfService}
              onChange={(e) => setTermsOfService(e.target.value)}
              placeholder="Terms of Service text..."
              style={{ fontSize: 13, lineHeight: 1.5 }}
            />
          </div>

          {/* Custom CSS Editor */}
          <div className="sad-card">
            <h4 style={{ color: "#e2e8f0", margin: "0 0 8px", fontSize: 15 }}>Custom CSS Overrides</h4>
            <p style={{ color: "#94a3b8", fontSize: 12, margin: "0 0 12px" }}>
              Add custom CSS rules for special badges, navigation styles, or background effects.
            </p>
            <textarea
              className="sad-field-input"
              rows={4}
              value={customCss}
              onChange={(e) => setCustomCss(e.target.value)}
              placeholder="/* Example: .brand-title { text-transform: uppercase; } */"
              style={{ fontFamily: "monospace", fontSize: 12, lineHeight: 1.5 }}
            />
          </div>

        </div>

        {/* Right Column: Live Component Preview */}
        <div>
          <div className="sad-card" style={{ position: "sticky", top: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 14 }}>Live Component Preview</h4>
              <span style={{ fontSize: 11, background: `${primaryColor}25`, color: primaryColor, padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                Active Theme
              </span>
            </div>

            {/* Preview Card Box */}
            <div
              style={{
                background: mode === "light" ? "#f8fafc" : "#0f172a",
                color: mode === "light" ? "#0f172a" : "#f8fafc",
                borderRadius: borderRadius,
                padding: 20,
                border: `1px solid ${primaryColor}40`,
                display: "flex",
                flexDirection: "column",
                gap: 14,
                fontFamily: fontFamily,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: "50%", background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>
                  ⚡
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>FlowForge Enterprise</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>Theme Token System</div>
                </div>
              </div>

              <div style={{ fontSize: 13, lineHeight: 1.5, opacity: 0.9 }}>
                Preview how buttons, pills, stats cards, and action highlights render with your custom palette.
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span style={{ background: primaryColor, color: "#fff", padding: "4px 10px", borderRadius: borderRadius, fontSize: 12, fontWeight: 600 }}>
                  Primary Action
                </span>
                <span style={{ background: `${accentColor}25`, color: accentColor, border: `1px solid ${accentColor}50`, padding: "4px 10px", borderRadius: borderRadius, fontSize: 12, fontWeight: 600 }}>
                  Secondary Tag
                </span>
              </div>

              <button
                type="button"
                style={{
                  width: "100%",
                  padding: "10px 16px",
                  borderRadius: borderRadius,
                  background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
                  color: "#fff",
                  border: "none",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Sample Call to Action →
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
