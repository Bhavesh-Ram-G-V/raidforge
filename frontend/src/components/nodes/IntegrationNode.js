import React, { memo, useCallback } from "react";
import { Handle, Position } from "reactflow";

const NODE_CONFIG = {
  coc_trigger:              { color: "#f59e0b", icon: "⚔️", bg: "linear-gradient(135deg, #b45309, #d97706)", subtitle: "Starts your automation" },
  coc_locate_collectors:    { color: "#c026d3", icon: "🔭", bg: "linear-gradient(135deg, #86198f, #a21caf)", subtitle: "Finds all Elixir Collectors" },
  coc_check_collector_full: { color: "#0284c7", icon: "⚖️", bg: "linear-gradient(135deg, #0369a1, #0284c7)", subtitle: "Checks if collectors are ready" },
  coc_harvest_elixir:       { color: "#9333ea", icon: "⚗️", bg: "linear-gradient(135deg, #6b21a8, #9333ea)", subtitle: "Transfers Elixir to Storage" },
  coc_delay:                { color: "#d97706", icon: "⏳", bg: "linear-gradient(135deg, #92400e, #b45309)", subtitle: "Pauses before next step" },
  coc_repeat:               { color: "#0891b2", icon: "🔁", bg: "linear-gradient(135deg, #155e75, #0891b2)", subtitle: "Loops back to an earlier step" },
  logger:                   { color: "#374151", icon: "📝", bg: "rgba(55,65,81,0.85)", subtitle: "Records a note" },
};

const FRIENDLY_LABELS = {
  mode: "Start Mode",
  intervalSeconds: "Repeat Every (Seconds)",
  resourceType: "Village Resource",
  thresholdPct: "Fullness Threshold (%)",
  milliseconds: "Wait Duration (ms)",
  maxIterations: "Maximum Loops",
  targetNodeId: "Loop Back To Step",
};

const STATUS_BADGES = {
  RUNNING:           { label: "⚙ Running", cls: "node-st-running" },
  SUCCEEDED:         { label: "✓ Done", cls: "node-st-succeeded" },
  SKIPPED:           { label: "↷ Not Taken", cls: "node-st-skipped" },
  WAITING_TIMER:     { label: "⏳ Waiting", cls: "node-st-waiting" },
  WAITING_AGENT:     { label: "📡 Paused", cls: "node-st-waiting" },
  RECOVERY_REQUIRED: { label: "⚡ Saved", cls: "node-st-crash" },
  RECONCILING:       { label: "🔄 Resuming", cls: "node-st-waiting" },
  FAILED:            { label: "✕ Blocked", cls: "node-st-failed" },
};

function FieldInput({ field, value, onChange, availableSteps = [] }) {
  const v = value !== undefined && value !== null ? value : field.default ?? "";

  if (field.name === "targetNodeId" && availableSteps.length > 0) {
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)}>
        {availableSteps.map((step) => (
          <option key={step.id} value={step.id}>
            {step.label}
          </option>
        ))}
      </select>
    );
  }

  if (field.name === "milliseconds") {
    const secs = Math.max(1, Math.round(Number(v || 5000) / 1000));
    return (
      <select
        value={String(v || "5000")}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="2000">2 seconds</option>
        <option value="5000">5 seconds</option>
        <option value="10000">10 seconds</option>
        <option value="30000">30 seconds</option>
        <option value="60000">1 minute</option>
        {!["2000", "5000", "10000", "30000", "60000"].includes(String(v)) && (
          <option value={String(v)}>{secs} seconds</option>
        )}
      </select>
    );
  }

  if (field.type === "select") {
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)}>
        {(field.options || []).map((opt) => (
          <option key={opt} value={opt}>
            {opt === "manual"
              ? "Manual Start"
              : opt === "interval"
              ? "Automatic Interval"
              : opt === "elixir"
              ? "Elixir Collectors"
              : opt}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      type="number"
      min={field.name === "thresholdPct" ? 1 : 1}
      max={field.name === "thresholdPct" ? 100 : field.name === "maxIterations" ? 50 : undefined}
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

  const cfg = NODE_CONFIG[data.nodeName] || {
    color: "#4b5563",
    icon: "⬡",
    bg: "rgba(75,85,99,0.85)",
    subtitle: "Automation step",
  };

  const allActions = data.actions || [];
  const activeActionName = data.params?.action || allActions[0]?.name || "";
  const action = allActions.find((a) => a.name === activeActionName) || allActions[0];
  // Hide code-like internal safety fields from no-code UI
  const fields = (action?.fields || []).filter(
    (f) => f.name !== "gemCost" && f.name !== "zeroGemSpendLock"
  );

  const execStatus = data.executionStatus;
  const statusInfo = execStatus ? STATUS_BADGES[execStatus] : null;
  const outputs = data.outputs || (data.hasSource === false ? [] : ["out"]);

  return (
    <div className={`node-wrap clash-node ${statusInfo ? statusInfo.cls : ""}`}>
      {data.hasTarget !== false && (
        <Handle type="target" position={Position.Left} style={{ left: -6, background: "#f5b935" }} />
      )}

      <div className="node-header" style={{ background: cfg.bg }}>
        <span className="node-header-icon">{cfg.icon}</span>
        <span className="node-header-title">{data.displayName || data.nodeName}</span>
        {statusInfo && (
          <span className={`node-exec-pill ${statusInfo.cls}`}>
            {data.recovered && execStatus === "SUCCEEDED" ? "✓ Saved" : statusInfo.label}
          </span>
        )}
      </div>

      <div className="node-body">
        <div className="node-subtitle">{cfg.subtitle}</div>

        {fields.map((field) => (
          <React.Fragment key={field.name}>
            <div className="node-field-label">
              {FRIENDLY_LABELS[field.name] || field.name}
            </div>
            <FieldInput
              field={field}
              value={data.params?.[field.name]}
              onChange={(val) => updateParam(field.name, val)}
              availableSteps={data.availableSteps || []}
            />
          </React.Fragment>
        ))}

        {data.nodeName === "coc_harvest_elixir" && (
          <div className="zero-gem-badge">🛡️ Zero-Gem-Spend Lock Enabled</div>
        )}
      </div>

      {data.hasSource !== false && outputs.length === 1 && (
        <Handle
          type="source"
          id={outputs[0]}
          position={Position.Right}
          style={{ right: -6, background: "#f5b935" }}
        />
      )}

      {data.hasSource !== false && outputs.length > 1 && (
        <div className="node-multi-handles">
          {outputs.map((port, idx) => {
            const topPct = Math.round(((idx + 1) / (outputs.length + 1)) * 100);
            const handleColor =
              port === "true"
                ? "#22c55e"
                : port === "false"
                ? "#f59e0b"
                : port === "loop"
                ? "#38bdf8"
                : "#a855f7";
            const friendlyPort =
              port === "true"
                ? "Yes"
                : port === "false"
                ? "No"
                : port === "loop"
                ? "Loop"
                : "Finish";
            return (
              <React.Fragment key={port}>
                <span
                  className="handle-port-label"
                  style={{ top: `${topPct}%`, color: handleColor }}
                >
                  {friendlyPort}
                </span>
                <Handle
                  type="source"
                  id={port}
                  position={Position.Right}
                  style={{
                    top: `${topPct}%`,
                    right: -6,
                    background: handleColor,
                    width: 11,
                    height: 11,
                  }}
                />
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default memo(IntegrationNode);
