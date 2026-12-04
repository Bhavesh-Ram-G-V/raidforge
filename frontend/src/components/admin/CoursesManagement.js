import React, { useState } from "react";

export default function CoursesManagement({ coursesInfo, onSave, publishing }) {
  const [courses, setCourses] = useState(coursesInfo?.courses || coursesInfo || [
    { title: "FlowForge Fundamentals & Graph Architecture", level: "Beginner", duration: "2.5 Hours", lessons: 12, status: "Active" },
    { title: "Building AI Agents with Gemini & LLM Nodes", level: "Intermediate", duration: "4.0 Hours", lessons: 18, status: "Active" },
    { title: "Enterprise Webhook Routing & Security Controls", level: "Advanced", duration: "3.5 Hours", lessons: 15, status: "Active" },
  ]);
  const [saved, setSaved] = useState(false);

  const handleUpdate = (idx, field, value) => {
    const next = [...courses];
    next[idx][field] = value;
    setCourses(next);
  };

  const handleAdd = () => {
    setCourses([
      ...courses,
      { title: "Mastering Custom BYOA OAuth Credentials", level: "Advanced", duration: "3.0 Hours", lessons: 14, status: "Active" },
    ]);
  };

  const handleDelete = (idx) => {
    setCourses(courses.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    await onSave({ courses_info: { courses } });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2 style={{ color: "#fff", margin: 0, fontSize: 24, fontWeight: 700, fontFamily: "Playfair Display, serif" }}>
            Our Courses & Certification Management
          </h2>
          <p style={{ color: "#94a3b8", margin: "4px 0 0", fontSize: 14 }}>
            Manage interactive training courses, certification tracks, and user learning paths.
          </p>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            type="button"
            onClick={handleAdd}
            className="sa-submit-btn"
            style={{ width: "auto", padding: "10px 18px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)" }}
          >
            + Add Course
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

      <div className="sad-card">
        <table className="sad-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ background: "rgba(255,255,255,0.02)", textAlign: "left", fontSize: 11, color: "#64748b" }}>
              <th style={{ padding: 12 }}>COURSE TITLE</th>
              <th style={{ padding: 12 }}>DIFFICULTY LEVEL</th>
              <th style={{ padding: 12 }}>DURATION</th>
              <th style={{ padding: 12 }}>LESSONS</th>
              <th style={{ padding: 12 }}>STATUS</th>
              <th style={{ padding: 12, textAlign: "right" }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c, idx) => (
              <tr key={idx} style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                <td style={{ padding: 12 }}>
                  <input
                    className="sad-field-input"
                    value={c.title}
                    onChange={(e) => handleUpdate(idx, "title", e.target.value)}
                    style={{ fontWeight: 600 }}
                  />
                </td>
                <td style={{ padding: 12 }}>
                  <select
                    className="sad-field-input"
                    value={c.level}
                    onChange={(e) => handleUpdate(idx, "level", e.target.value)}
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </td>
                <td style={{ padding: 12 }}>
                  <input
                    className="sad-field-input"
                    value={c.duration}
                    onChange={(e) => handleUpdate(idx, "duration", e.target.value)}
                  />
                </td>
                <td style={{ padding: 12 }}>
                  <input
                    type="number"
                    className="sad-field-input"
                    value={c.lessons}
                    onChange={(e) => handleUpdate(idx, "lessons", parseInt(e.target.value) || 0)}
                    style={{ width: 80 }}
                  />
                </td>
                <td style={{ padding: 12 }}>
                  <span style={{ background: "rgba(16,185,129,0.15)", color: "#10b981", padding: "4px 10px", borderRadius: 12, fontSize: 11, fontWeight: 600 }}>
                    {c.status}
                  </span>
                </td>
                <td style={{ padding: 12, textAlign: "right" }}>
                  <button
                    type="button"
                    onClick={() => handleDelete(idx)}
                    style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 14 }}
                  >
                    🗑 Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
