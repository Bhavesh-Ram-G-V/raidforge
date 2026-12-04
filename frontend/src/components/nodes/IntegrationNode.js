import React, { memo, useCallback } from "react";
import { Handle, Position } from "reactflow";

const NODE_CONFIG = {
  trigger:          { color: "#7c3aed", icon: "⚡", bg: "rgba(124,58,237,0.85)" },
  schedule_trigger: { color: "#6d28d9", icon: "⏰", bg: "rgba(109,40,217,0.85)" },
  telegram_trigger: { color: "#1a7abf", icon: "📩", bg: "rgba(26,122,191,0.85)" },
  slack_trigger:    { color: "#4a154b", icon: "💬", bg: "rgba(74,21,75,0.9)" },
  email_trigger:    { color: "#ea580c", icon: "📨", bg: "rgba(234,88,12,0.85)" },
  telegram:         { color: "#229ed9", icon: "✈️",  bg: "rgba(34,158,217,0.85)" },
  http:             { color: "#0891b2", icon: "🌐", bg: "rgba(8,145,178,0.85)" },
  email:            { color: "#ea580c", icon: "📧", bg: "rgba(234,88,12,0.85)" },
  slack:            { color: "#4a154b", icon: "💬", bg: "rgba(74,21,75,0.9)" },
  logger:           { color: "#374151", icon: "📝", bg: "rgba(55,65,81,0.85)" },
  vuln_scanner:     { color: "#dc2626", icon: "🔍", bg: "rgba(220,38,38,0.85)" },
  ai:               { color: "#059669", icon: "🤖", bg: "rgba(5,150,105,0.85)" },
  image_fetcher:    { color: "#7c3aed", icon: "🖼️",  bg: "rgba(124,58,237,0.85)" },
  linkedin:         { color: "#0077B5", icon: "💼", bg: "rgba(0,119,181,0.90)" },
  facebook:         { color: "#1877F2", icon: "📘", bg: "rgba(24,119,242,0.90)" },
  instagram:        { color: "#E1306C", icon: "📸", bg: "rgba(225,48,108,0.90)" },
  google_drive:     { color: "#4285F4", icon: "📁", bg: "rgba(66,133,244,0.85)" },
  google_calendar:  { color: "#34A853", icon: "📅", bg: "rgba(52,168,83,0.85)" },
  google_sheets:    { color: "#0F9D58", icon: "📊", bg: "rgba(15,157,88,0.85)" },
  google_docs:      { color: "#4285F4", icon: "📄", bg: "rgba(66,133,244,0.85)" },
};

function FieldInput({ field, value, onChange }) {
  const v = value !== undefined && value !== null ? value : (field.default ?? "");

  if (field.type === "select") {
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)}>
        {(field.options || []).map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    );
  }
  if (field.type === "password") {
    return (
      <input
        type="password"
        value={v}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder || ""}
      />
    );
  }
  if (field.type === "text" || field.type === "json") {
    return (
      <textarea
        value={v}
        onChange={(e) => onChange(e.target.value)}
        placeholder={field.placeholder || ""}
        rows={2}
      />
    );
  }
  return (
    <input
      type="text"
      value={v}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.placeholder || ""}
    />
  );
}

function IntegrationNode({ data, id }) {
  const updateParam = useCallback(
    (field, value) => {
      data.onParamChange?.(id, data.nodeName, field, value);
    },
    [data, id]
  );

  const cfg = NODE_CONFIG[data.nodeName] || { color: "#4b5563", icon: "⬡", bg: "rgba(75,85,99,0.85)" };

  // Determine the active action: use params.action if set, otherwise default to first action
  const allActions = data.actions || [];
  const hasMultipleActions = allActions.length > 1;
  const activeActionName = data.params?.action || allActions[0]?.name || "";
  const action = allActions.find((a) => a.name === activeActionName) || allActions[0];
  const fields = action?.fields || [];


  return (
    <div className="node-wrap">
      {/* Top Handle (input) */}
      {data.hasTarget !== false && (
        <Handle type="target" position={Position.Top} style={{ top: -5 }} />
      )}

      {/* Node Header */}
      <div
        className="node-header"
        style={{
          background: cfg.bg,
          backdropFilter: "blur(8px)",
        }}
      >
        <span className="node-header-icon">{cfg.icon}</span>
        <span className="node-header-title">{data.displayName || data.nodeName}</span>
        <span className="node-id-label">{id}</span>
      </div>

      {/* Node Body */}
      <div className="node-body">
        {/* Action selector — shown only when the node supports multiple actions */}
        {hasMultipleActions && (
          <React.Fragment>
            <div className="node-field-label">ACTION</div>
            <select
              value={activeActionName}
              onChange={(e) => updateParam("action", e.target.value)}
            >
              {allActions.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.displayName || a.name}
                </option>
              ))}
            </select>
          </React.Fragment>
        )}

        {fields.map((field) => (
          <React.Fragment key={field.name}>
            <div className="node-field-label">{field.name}</div>
            <FieldInput
              field={field}
              value={data.params?.[field.name]}
              onChange={(val) => updateParam(field.name, val)}
            />
          </React.Fragment>
        ))}

        {data.credentials?.length > 0 && (
          <div className="node-credentials-warning">
            🔑 Needs: {data.credentials.map((c) => c.name).join(", ")}
          </div>
        )}

        {/* Trigger webhook hints */}
        {data.nodeName === "telegram_trigger" && (
          <div className="node-webhook-hint">
            📡 Webhook: /webhook/telegram/&#123;workflowId&#125;
          </div>
        )}
        {data.nodeName === "slack_trigger" && (
          <div className="node-webhook-hint">
            💬 Webhook: /webhook/slack/&#123;workflowId&#125;
          </div>
        )}
        {data.nodeName === "email_trigger" && (
          <div className="node-webhook-hint">
            📨 Polls IMAP every 60s. Save & configure credentials.
          </div>
        )}
      </div>

      {/* Bottom Handle (output) */}
      {data.hasSource !== false && (
        <Handle type="source" position={Position.Bottom} style={{ bottom: -5 }} />
      )}
    </div>
  );
}

export default memo(IntegrationNode);
