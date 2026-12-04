import React, { useState, useEffect } from "react";

const API = process.env.REACT_APP_API_URL || "/api";

export default function KnowledgeHubManagement({ authHeader }) {
  const [articles, setArticles]         = useState([]);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState("");
  const [categoryFilter, setCategory]   = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle]               = useState("");
  const [category, setArticleCat]       = useState("Technology");
  const [author, setAuthor]             = useState("Admin User");
  const [content, setContent]           = useState("");
  const [submitting, setSubmitting]     = useState(false);

  const fetchArticles = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/admin/articles`, { headers: authHeader() });
      if (res.ok) {
        const data = await res.json();
        setArticles(data);
      }
    } catch { /* ignore */ }
    setLoading(false);
  };

  useEffect(() => {
    fetchArticles();
  }, []);

  const handleCreateArticle = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API}/admin/articles`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ title, category, author, status: "Published", content }),
      });
      if (res.ok) {
        setTitle("");
        setContent("");
        setShowAddModal(false);
        fetchArticles();
      }
    } catch { /* ignore */ }
    setSubmitting(false);
  };

  const handleDeleteArticle = async (id) => {
    if (!window.confirm("Are you sure you want to delete this article?")) return;
    try {
      await fetch(`${API}/admin/articles/${id}`, {
        method: "DELETE",
        headers: authHeader(),
      });
      fetchArticles();
    } catch { /* ignore */ }
  };

  const filtered = articles.filter((a) => {
    const matchSearch = a.title.toLowerCase().includes(search.toLowerCase()) || a.author.toLowerCase().includes(search.toLowerCase());
    const matchCat    = categoryFilter === "all" || a.category.toLowerCase() === categoryFilter.toLowerCase();
    const matchStat   = statusFilter === "all" || a.status.toLowerCase() === statusFilter.toLowerCase();
    return matchSearch && matchCat && matchStat;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Header matching Screenshot 3 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Knowledge Hub Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage your premium blog, success stories, metrics, and publishing from one place.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          style={{
            padding: "10px 22px", borderRadius: 8, border: "none",
            background: "linear-gradient(135deg, #059669, #10b981)", color: "#fff",
            fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 8,
          }}
        >
          ➕ Add New Article
        </button>
      </div>

      {/* Search & Filter Bar matching Screenshot 3 */}
      <div className="sad-card" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", padding: 14 }}>
        <div style={{ flex: 1, minWidth: 260, position: "relative" }}>
          <span style={{ position: "absolute", left: 12, top: 10, color: "#64748b" }}>🔍</span>
          <input
            type="text"
            className="sad-field-input"
            placeholder="Search articles by title or author…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: 36 }}
          />
        </div>

        <select
          className="sad-field-input"
          value={categoryFilter}
          onChange={(e) => setCategory(e.target.value)}
          style={{ width: 160 }}
        >
          <option value="all">All Categories</option>
          <option value="skills">Skills</option>
          <option value="technology">Technology</option>
          <option value="sustainability">Sustainability</option>
        </select>

        <select
          className="sad-field-input"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ width: 150 }}
        >
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>

        <button
          type="button"
          style={{
            padding: "8px 14px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.03)", color: "#94a3b8", fontSize: 12, fontWeight: 500,
          }}
        >
          🔀 Newest First
        </button>
      </div>

      {/* Articles Table matching Screenshot 3 */}
      <div className="sad-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="sad-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "rgba(255,255,255,0.02)", textAlign: "left", fontSize: 11, color: "#64748b", textTransform: "uppercase" }}>
              <th style={{ padding: "14px 20px" }}>ARTICLE</th>
              <th style={{ padding: "14px 16px" }}>CATEGORY</th>
              <th style={{ padding: "14px 16px" }}>AUTHOR</th>
              <th style={{ padding: "14px 16px" }}>DATE</th>
              <th style={{ padding: "14px 16px" }}>STATUS</th>
              <th style={{ padding: "14px 16px" }}>VIEWS</th>
              <th style={{ padding: "14px 20px", textAlign: "right" }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: 30, color: "#94a3b8" }}>
                  Loading knowledge hub articles…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: 30, color: "#94a3b8" }}>
                  No articles found matching filters.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id} style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                  <td style={{ padding: "14px 20px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <div style={{ width: 42, height: 32, borderRadius: 6, background: "rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>
                        📖
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, color: "#fff", fontSize: 14 }}>{item.title}</div>
                        <div style={{ fontSize: 12, color: "#64748b" }}>/blog/{item.slug}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: "14px 16px" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, background: "rgba(255,255,255,0.08)", color: "#e2e8f0", padding: "3px 10px", borderRadius: 12, textTransform: "uppercase" }}>
                      {item.category}
                    </span>
                  </td>
                  <td style={{ padding: "14px 16px", color: "#e2e8f0", fontSize: 13 }}>{item.author}</td>
                  <td style={{ padding: "14px 16px", color: "#94a3b8", fontSize: 13 }}>
                    {new Date(item.created_at).toLocaleDateString()}
                  </td>
                  <td style={{ padding: "14px 16px" }}>
                    <span style={{ fontSize: 11, fontWeight: 700, background: item.status === "Published" ? "rgba(16,185,129,0.15)" : "rgba(245,158,11,0.15)", color: item.status === "Published" ? "#10b981" : "#f59e0b", padding: "3px 10px", borderRadius: 12 }}>
                      ● {item.status}
                    </span>
                  </td>
                  <td style={{ padding: "14px 16px", color: "#e2e8f0", fontSize: 13, fontWeight: 600 }}>
                    {item.views?.toLocaleString()}
                  </td>
                  <td style={{ padding: "14px 20px", textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => handleDeleteArticle(item.id)}
                      style={{ background: "transparent", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", borderRadius: 6, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Article Modal */}
      {showAddModal && (
        <div className="sad-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="sad-modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="sad-modal-header">
              <h3>📖 Add Knowledge Hub Article</h3>
              <button className="sad-modal-close" onClick={() => setShowAddModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateArticle} className="sad-modal-form" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="sad-field-label">Article Title</label>
                <input className="sad-field-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Top 5 Skills for Modern Engineers" required autoFocus />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <div>
                  <label className="sad-field-label">Category</label>
                  <select className="sad-field-input" value={category} onChange={(e) => setArticleCat(e.target.value)}>
                    <option value="Technology">Technology</option>
                    <option value="Skills">Skills</option>
                    <option value="Sustainability">Sustainability</option>
                  </select>
                </div>
                <div>
                  <label className="sad-field-label">Author Name</label>
                  <input className="sad-field-input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Dr. Priya Sharma" />
                </div>
              </div>
              <div>
                <label className="sad-field-label">Content Excerpt / Body</label>
                <textarea className="sad-field-input" rows={4} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Enter article summary..." />
              </div>
              <div className="sad-modal-footer">
                <button type="button" className="sad-modal-cancel" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="sad-modal-submit" disabled={submitting}>
                  {submitting ? "Publishing…" : "Publish Article"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
