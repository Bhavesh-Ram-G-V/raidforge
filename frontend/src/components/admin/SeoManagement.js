import React, { useState } from "react";

export default function SeoManagement({ siteSettings, onSave, publishing }) {
  const [activeTab, setActiveTab] = useState("technical"); // page | global | technical

  // Global SEO state
  const [globalSeo, setGlobalSeo] = useState(siteSettings?.seo_global || {
    siteName: "FlowForge",
    titleTemplate: "%s | FlowForge",
    defaultMetaDescription: "Empowering automated workflows and intelligent enterprise productivity.",
    googleSiteVerification: "",
    bingVerification: "",
    googleAnalyticsId: "",
    canonicalBaseUrl: "https://flowforge.io",
  });

  // Pages SEO state
  const [pagesSeo, setPagesSeo] = useState(siteSettings?.seo_pages || {
    home: { title: "Home - Visual Workflow Automation", metaDescription: "Build, automate, and scale your workflows visually.", index: true, follow: true },
    about: { title: "About Us - FlowForge Mission & Team", metaDescription: "Learn about our mission, vision, leadership team, and company story.", index: true, follow: true },
    services: { title: "Services & Enterprise Solutions", metaDescription: "Explore our enterprise workflow automation services and digital transformations.", index: true, follow: true },
    case_studies: { title: "Case Studies & Customer Impact", metaDescription: "Read how leading organizations transform business operations with FlowForge.", index: true, follow: true },
    knowledge_hub: { title: "Knowledge Hub & Engineering Blog", metaDescription: "Insights, technical guides, and articles on enterprise automation.", index: true, follow: true },
    courses: { title: "Interactive Learning & Certification Courses", metaDescription: "Master workflow architecture with our self-paced courses.", index: true, follow: true },
    csr: { title: "CSR & ESG Sustainability Initiatives", metaDescription: "Our commitment to environmental sustainability and community empowerment.", index: true, follow: true },
    contact: { title: "Contact Sales & Technical Support", metaDescription: "Get in touch with our global support and solution architecture teams.", index: true, follow: true },
  });

  const [selectedPage, setSelectedPage] = useState("home");

  // Technical SEO state (Sitemap & Robots.txt)
  const [sitemapXml, setSitemapXml] = useState(siteSettings?.sitemap_xml || `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://flowforge.io/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>
  <url><loc>https://flowforge.io/about</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>
  <url><loc>https://flowforge.io/services</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>
  <url><loc>https://flowforge.io/knowledge-hub</loc><changefreq>daily</changefreq><priority>0.9</priority></url>
  <url><loc>https://flowforge.io/csr</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>
  <url><loc>https://flowforge.io/contact</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>
</urlset>`);

  const [robotsTxt, setRobotsTxt] = useState(siteSettings?.robots_txt || `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /super-admin/
Disallow: /api/

Sitemap: https://flowforge.io/sitemap.xml`);

  const [saved, setSaved] = useState(false);

  const handleSaveSeo = async () => {
    await onSave({
      seo_global: globalSeo,
      seo_pages: pagesSeo,
      sitemap_xml: sitemapXml,
      robots_txt: robotsTxt,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const handlePageChange = (field, value) => {
    setPagesSeo((prev) => ({
      ...prev,
      [selectedPage]: {
        ...prev[selectedPage],
        [field]: value,
      },
    }));
  };

  const curPage = pagesSeo[selectedPage] || { title: "", metaDescription: "", index: true, follow: true };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Top Title & Subtitle */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            SEO Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage search engine settings for all website pages from one place.
          </p>
        </div>
        <button
          onClick={handleSaveSeo}
          disabled={publishing}
          className="sa-submit-btn"
          style={{ width: "auto", padding: "10px 24px", background: "linear-gradient(135deg, #059669, #10b981)" }}
        >
          {publishing ? "Publishing…" : saved ? "✓ SEO Settings Published!" : "Publish Changes →"}
        </button>
      </div>

      {/* Tabs Pill Navigation (Page SEO | Global Settings | Technical SEO) */}
      <div style={{ display: "flex", gap: 8, background: "rgba(255,255,255,0.03)", padding: 6, borderRadius: 10, width: "fit-content" }}>
        <button
          type="button"
          onClick={() => setActiveTab("page")}
          style={{
            padding: "8px 18px", borderRadius: 8, border: "none",
            background: activeTab === "page" ? "#fff" : "transparent",
            color: activeTab === "page" ? "#0f172a" : "#94a3b8",
            fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          🔍 Page SEO
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("global")}
          style={{
            padding: "8px 18px", borderRadius: 8, border: "none",
            background: activeTab === "global" ? "#fff" : "transparent",
            color: activeTab === "global" ? "#0f172a" : "#94a3b8",
            fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          🌐 Global Settings
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("technical")}
          style={{
            padding: "8px 18px", borderRadius: 8, border: "none",
            background: activeTab === "technical" ? "#fff" : "transparent",
            color: activeTab === "technical" ? "#0f172a" : "#94a3b8",
            fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          ⚙️ Technical SEO
        </button>
      </div>

      {/* TAB 1: Page SEO */}
      {activeTab === "page" && (
        <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 20 }}>
          {/* Page list selector */}
          <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 6, padding: 12 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase", padding: "4px 8px" }}>
              Select Page
            </span>
            {Object.keys(pagesSeo).map((pKey) => (
              <button
                key={pKey}
                onClick={() => setSelectedPage(pKey)}
                style={{
                  textAlign: "left", padding: "10px 12px", borderRadius: 6, border: "none",
                  background: selectedPage === pKey ? "rgba(16,185,129,0.15)" : "transparent",
                  color: selectedPage === pKey ? "#10b981" : "#e2e8f0",
                  fontWeight: selectedPage === pKey ? 600 : 400,
                  fontSize: 13, cursor: "pointer", textTransform: "capitalize",
                }}
              >
                📄 {pKey.replace("_", " ")}
              </button>
            ))}
          </div>

          {/* Form and SERP snippet */}
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Meta Configuration ({selectedPage.toUpperCase()})</h4>

              <div>
                <label className="sad-field-label">Meta Title Tag</label>
                <input
                  type="text"
                  className="sad-field-input"
                  value={curPage.title}
                  onChange={(e) => handlePageChange("title", e.target.value)}
                  style={{ marginTop: 6 }}
                />
                <span style={{ fontSize: 11, color: "#64748b", marginTop: 4, display: "block" }}>
                  Recommended length: 50-60 characters ({curPage.title?.length || 0} chars)
                </span>
              </div>

              <div>
                <label className="sad-field-label">Meta Description</label>
                <textarea
                  className="sad-field-input"
                  rows={3}
                  value={curPage.metaDescription}
                  onChange={(e) => handlePageChange("metaDescription", e.target.value)}
                  style={{ marginTop: 6, lineHeight: 1.5 }}
                />
                <span style={{ fontSize: 11, color: "#64748b", marginTop: 4, display: "block" }}>
                  Recommended length: 150-160 characters ({curPage.metaDescription?.length || 0} chars)
                </span>
              </div>

              <div style={{ display: "flex", gap: 20, marginTop: 6 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, color: "#e2e8f0", fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={curPage.index}
                    onChange={(e) => handlePageChange("index", e.target.checked)}
                  />
                  Index Page (Allow Search Engines)
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: 8, color: "#e2e8f0", fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={curPage.follow}
                    onChange={(e) => handlePageChange("follow", e.target.checked)}
                  />
                  Follow Links (Pass Link Juice)
                </label>
              </div>
            </div>

            {/* Google SERP Snippet Preview */}
            <div className="sad-card">
              <h4 style={{ color: "#e2e8f0", margin: "0 0 12px", fontSize: 14 }}>Google Search Snippet Preview</h4>
              <div style={{ background: "#ffffff", padding: 16, borderRadius: 8, color: "#202124", fontFamily: "Arial, sans-serif" }}>
                <div style={{ fontSize: 12, color: "#202124" }}>https://flowforge.io › {selectedPage}</div>
                <div style={{ fontSize: 18, color: "#1a0dab", fontWeight: 400, margin: "4px 0 6px", cursor: "pointer", textDecoration: "underline" }}>
                  {curPage.title || "Page Title"}
                </div>
                <div style={{ fontSize: 13, color: "#4d5156", lineHeight: 1.48 }}>
                  {curPage.metaDescription || "Please enter a meta description..."}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Global Settings */}
      {activeTab === "global" && (
        <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Global Meta & Webmaster Verification</h4>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <label className="sad-field-label">Website Name</label>
              <input
                type="text"
                className="sad-field-input"
                value={globalSeo.siteName}
                onChange={(e) => setGlobalSeo({ ...globalSeo, siteName: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>

            <div>
              <label className="sad-field-label">Title Template</label>
              <input
                type="text"
                className="sad-field-input"
                value={globalSeo.titleTemplate}
                onChange={(e) => setGlobalSeo({ ...globalSeo, titleTemplate: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>
          </div>

          <div>
            <label className="sad-field-label">Default Meta Description</label>
            <textarea
              className="sad-field-input"
              rows={2}
              value={globalSeo.defaultMetaDescription}
              onChange={(e) => setGlobalSeo({ ...globalSeo, defaultMetaDescription: e.target.value })}
              style={{ marginTop: 6 }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
            <div>
              <label className="sad-field-label">Google Site Verification Tag</label>
              <input
                type="text"
                className="sad-field-input"
                value={globalSeo.googleSiteVerification}
                placeholder="google-site-verification=abc..."
                onChange={(e) => setGlobalSeo({ ...globalSeo, googleSiteVerification: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>

            <div>
              <label className="sad-field-label">Bing Webmaster Tag</label>
              <input
                type="text"
                className="sad-field-input"
                value={globalSeo.bingVerification}
                placeholder="msvalidate.01=xyz..."
                onChange={(e) => setGlobalSeo({ ...globalSeo, bingVerification: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>

            <div>
              <label className="sad-field-label">Google Analytics GA4 ID</label>
              <input
                type="text"
                className="sad-field-input"
                value={globalSeo.googleAnalyticsId}
                placeholder="G-XXXXXXX"
                onChange={(e) => setGlobalSeo({ ...globalSeo, googleAnalyticsId: e.target.value })}
                style={{ marginTop: 6 }}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Technical SEO (Sitemap & Robots.txt) - Matching Screenshot 5 */}
      {activeTab === "technical" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Cards Row: Sitemap & Robots.txt */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>

            {/* Sitemap Card */}
            <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 18 }}>⚙️</span>
                  <div>
                    <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Sitemap</h4>
                    <span style={{ fontSize: 12, color: "#94a3b8" }}>sitemap.xml</span>
                  </div>
                </div>
                <span style={{ background: "rgba(16,185,129,0.15)", color: "#10b981", padding: "3px 10px", borderRadius: 12, fontSize: 11, fontWeight: 700 }}>
                  GENERATED
                </span>
              </div>

              <div style={{ margin: "8px 0" }}>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#10b981", fontSize: 13, fontWeight: 600, textDecoration: "none" }}
                >
                  View Sitemap 🌐
                </a>
              </div>

              <textarea
                className="sad-field-input"
                rows={8}
                value={sitemapXml}
                onChange={(e) => setSitemapXml(e.target.value)}
                style={{ fontFamily: "monospace", fontSize: 11, lineHeight: 1.45 }}
              />
            </div>

            {/* Robots.txt Card */}
            <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 18 }}>🤖</span>
                  <div>
                    <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Robots.txt</h4>
                    <span style={{ fontSize: 12, color: "#94a3b8" }}>robots.txt</span>
                  </div>
                </div>
                <span style={{ background: "rgba(16,185,129,0.15)", color: "#10b981", padding: "3px 10px", borderRadius: 12, fontSize: 11, fontWeight: 700 }}>
                  ACTIVE
                </span>
              </div>

              <div style={{ margin: "8px 0" }}>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#10b981", fontSize: 13, fontWeight: 600, textDecoration: "none" }}
                >
                  View Robots.txt 🌐
                </a>
              </div>

              <textarea
                className="sad-field-input"
                rows={8}
                value={robotsTxt}
                onChange={(e) => setRobotsTxt(e.target.value)}
                style={{ fontFamily: "monospace", fontSize: 12, lineHeight: 1.45 }}
              />
            </div>
          </div>

          {/* Yellow Warning Banner matching screenshot 5 */}
          <div style={{
            background: "rgba(245,158,11,0.08)",
            border: "1px solid rgba(245,158,11,0.3)",
            borderRadius: 10,
            padding: 16,
            display: "flex",
            alignItems: "center",
            gap: 12,
            color: "#fef08a",
            fontSize: 13,
            lineHeight: 1.5,
          }}>
            <span style={{ fontSize: 20 }}>⚠️</span>
            <div>
              These files are automatically generated based on the Page Settings (Index Page, Follow Links).
              Any changes you make here will be instantly reflected in <strong>sitemap.xml</strong> and <strong>robots.txt</strong>.
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
