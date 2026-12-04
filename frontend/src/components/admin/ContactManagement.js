import React, { useState, useEffect, useCallback } from "react";

const API = process.env.REACT_APP_API_URL || "/api";

export default function ContactManagement({ contactInfo, onSave, publishing, authHeader }) {
  const [email, setEmail]               = useState(contactInfo?.email || "support@flowforge.io");
  const [phone, setPhone]               = useState(contactInfo?.phone || "+1 (800) 555-0199");
  const [responseRate, setResponseRate] = useState(contactInfo?.responseRate || "99%");
  const [locations, setLocations]       = useState(contactInfo?.officeLocations || [
    { city: "San Francisco", address: "100 Market St, Suite 400, CA", isPrimary: true },
    { city: "London", address: "25 City Road, EC1Y 1AA, UK", isPrimary: false },
  ]);

  const [newCity, setNewCity]           = useState("");
  const [newAddr, setNewAddr]           = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEnquiries, setShowEnquiries] = useState(false);
  const [enquiries, setEnquiries]       = useState([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(false);
  const [saved, setSaved]               = useState(false);

  const fetchEnquiries = useCallback(async () => {
    if (!authHeader) return;
    setLoadingEnquiries(true);
    try {
      const res = await fetch(`${API}/admin/enquiries`, { headers: authHeader() });
      if (res.ok) {
        const data = await res.json();
        setEnquiries(data);
      }
    } catch (err) {
      console.error("Fetch enquiries error:", err);
    } finally {
      setLoadingEnquiries(false);
    }
  }, [authHeader]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  const deleteEnquiry = async (id) => {
    if (!window.confirm("Are you sure you want to delete this enquiry?")) return;
    try {
      const res = await fetch(`${API}/admin/enquiries/${id}`, { method: "DELETE", headers: authHeader() });
      if (res.ok) fetchEnquiries();
    } catch (err) {
      console.error("Delete enquiry error:", err);
    }
  };

  const handleSaveContact = async () => {
    await onSave({
      contact_info: {
        email,
        phone,
        responseRate,
        officeLocations: locations,
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const handleAddLocation = (e) => {
    e.preventDefault();
    if (!newCity.trim() || !newAddr.trim()) return;
    setLocations([...locations, { city: newCity.trim(), address: newAddr.trim(), isPrimary: false }]);
    setNewCity("");
    setNewAddr("");
    setShowAddModal(false);
  };

  const handleRemoveLocation = (index) => {
    setLocations(locations.filter((_, i) => i !== index));
  };

  const exportCsv = () => {
    const csvContent = "data:text/csv;charset=utf-8," + ["City,Address,Primary", ...locations.map(l => `"${l.city}","${l.address}","${l.isPrimary}"`)].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "contact_locations.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Title & Top Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Contact Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage contact details, office locations, and view all website visitor enquiries.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="sad-modal-cancel"
            style={{ padding: "9px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600 }}
            onClick={() => window.open("/contact", "_blank")}
          >
            🌐 Preview Website
          </button>
          <button
            type="button"
            onClick={handleSaveContact}
            disabled={publishing}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 22px", background: "linear-gradient(135deg, #059669, #10b981)" }}
          >
            {publishing ? "Publishing…" : saved ? "✓ Contact Published!" : "Publish Changes →"}
          </button>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            style={{
              padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(16,185,129,0.3)",
              background: "rgba(16,185,129,0.1)", color: "#10b981", fontWeight: 600, fontSize: 13,
              cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
            }}
          >
            ➕ Add Office
          </button>

          <button
            type="button"
            onClick={() => setShowEnquiries(true)}
            style={{
              padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(99,102,241,0.3)",
              background: "rgba(99,102,241,0.12)", color: "#818cf8", fontWeight: 600, fontSize: 13,
              cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
            }}
          >
            ✉️ View Enquiries ({enquiries.length})
          </button>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          style={{
            padding: "8px 16px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.03)", color: "#e2e8f0", fontWeight: 500, fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
          }}
        >
          📥 Export CSV
        </button>
      </div>

      {/* Stat Cards Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18, cursor: "pointer" }} onClick={() => setShowEnquiries(true)}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(16,185,129,0.15)", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            🚀
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>TOTAL ENQUIRIES</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{enquiries.length}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(245,158,11,0.15)", color: "#f59e0b", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            📞
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>PHONE CALLS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>0</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18, cursor: "pointer" }} onClick={() => setShowEnquiries(true)}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(59,130,246,0.15)", color: "#3b82f6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            ✉️
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>EMAILS RECEIVED</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{enquiries.length}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(139,92,246,0.15)", color: "#8b5cf6", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            📍
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>OFFICE LOCATIONS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{locations.length}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(16,185,129,0.15)", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            ⚡
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>RESPONSE RATE</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{responseRate}</div>
          </div>
        </div>

        <div className="sad-card" style={{ display: "flex", alignItems: "center", gap: 16, padding: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(236,72,153,0.15)", color: "#ec4899", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
            👤
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>ACTIVE CONTACTS</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginTop: 2 }}>{enquiries.length}</div>
          </div>
        </div>

      </div>

      {/* Quick Settings Section */}
      <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Quick Communication Settings</h4>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
          <div>
            <label className="sad-field-label">Primary Support Email</label>
            <input
              type="email"
              className="sad-field-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </div>

          <div>
            <label className="sad-field-label">Contact Phone Number</label>
            <input
              type="text"
              className="sad-field-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </div>

          <div>
            <label className="sad-field-label">Target Response Rate SLA</label>
            <input
              type="text"
              className="sad-field-input"
              value={responseRate}
              onChange={(e) => setResponseRate(e.target.value)}
              style={{ marginTop: 6 }}
            />
          </div>
        </div>
      </div>

      {/* Office Locations List */}
      <div className="sad-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h4 style={{ color: "#e2e8f0", margin: 0, fontSize: 16 }}>Global Office Locations</h4>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {locations.map((loc, idx) => (
            <div
              key={idx}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "12px 16px", borderRadius: 8, background: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, color: "#fff", fontSize: 14 }}>
                  📍 {loc.city} {loc.isPrimary && <span style={{ fontSize: 11, background: "rgba(16,185,129,0.2)", color: "#10b981", padding: "2px 6px", borderRadius: 10, marginLeft: 6 }}>Primary HQ</span>}
                </div>
                <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{loc.address}</div>
              </div>
              <button
                type="button"
                onClick={() => handleRemoveLocation(idx)}
                style={{ background: "transparent", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", borderRadius: 6, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* View Enquiries Modal */}
      {showEnquiries && (
        <div className="sad-modal-overlay" onClick={() => setShowEnquiries(false)}>
          <div className="sad-modal" style={{ maxWidth: 760, width: "90%" }} onClick={(e) => e.stopPropagation()}>
            <div className="sad-modal-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 16, borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
              <h3 style={{ margin: 0, color: "#fff", fontSize: 18 }}>✉️ Website Enquiries ({enquiries.length})</h3>
              <button className="sad-modal-close" onClick={() => setShowEnquiries(false)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 18 }}>✕</button>
            </div>

            <div style={{ padding: "16px 0", maxHeight: 480, overflowY: "auto" }}>
              {loadingEnquiries ? (
                <div style={{ textAlign: "center", padding: 24, color: "#94a3b8" }}>Loading enquiries…</div>
              ) : enquiries.length === 0 ? (
                <div style={{ textAlign: "center", padding: 32, color: "#64748b" }}>No enquiries received yet.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {enquiries.map((enq) => (
                    <div key={enq.id} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, padding: 16 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <div>
                          <span style={{ fontWeight: 700, color: "#fff", fontSize: 14 }}>{enq.name || "Anonymous"}</span>
                          <span style={{ color: "#10b981", fontSize: 13, marginLeft: 8 }}>({enq.email})</span>
                        </div>
                        <span style={{ color: "#64748b", fontSize: 12 }}>{new Date(enq.created_at).toLocaleString()}</span>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#cbd5e1", marginBottom: 6 }}>Subject: {enq.subject || "General Enquiry"}</div>
                      <div style={{ fontSize: 13, color: "#94a3b8", background: "rgba(0,0,0,0.2)", padding: 10, borderRadius: 6, whiteSpace: "pre-wrap" }}>
                        {enq.message}
                      </div>
                      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
                        <button
                          onClick={() => deleteEnquiry(enq.id)}
                          style={{ background: "none", border: "1px solid rgba(239,68,68,0.3)", color: "#ef4444", padding: "4px 10px", borderRadius: 4, cursor: "pointer", fontSize: 11 }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Location Modal */}
      {showAddModal && (
        <div className="sad-modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="sad-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="sad-modal-header">
              <h3>📍 Add Office Location</h3>
              <button className="sad-modal-close" onClick={() => setShowAddModal(false)}>✕</button>
            </div>
            <form onSubmit={handleAddLocation} className="sad-modal-form" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div>
                <label className="sad-field-label">City Name</label>
                <input className="sad-field-input" value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="e.g. Tokyo" required autoFocus />
              </div>
              <div>
                <label className="sad-field-label">Full Street Address</label>
                <input className="sad-field-input" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} placeholder="e.g. Roppongi Hills Tower 10F, Tokyo" required />
              </div>
              <div className="sad-modal-footer">
                <button type="button" className="sad-modal-cancel" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="sad-modal-submit">Add Location</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
