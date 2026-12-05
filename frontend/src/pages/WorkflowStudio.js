import React, { useState, useEffect, useCallback, useRef } from "react";
import WorkflowCanvas from "../components/WorkflowCanvas";
import ClashAnimatedBackdrop from "../components/ClashAnimatedBackdrop";
import { toast } from "../components/ToastNotification";
import { API, useStudio } from "../context/StudioContext";

const STEP_TITLES = {
  coc_trigger: "Start Automation",
  coc_locate_collectors: "Locate Elixir Miners",
  coc_check_collector_full: "Check if Elixir Miners Full",
  coc_harvest_elixir: "Collect Elixir to Storage",
  coc_delay: "Wait Timer",
  coc_repeat: "Repeat Loop",
};

const RUN_STATUS_LABELS = {
  QUEUED: "Queued",
  RUNNING: "Running",
  WAITING_TIMER: "Waiting on Timer",
  WAITING_AGENT: "Paused (No Wi-Fi)",
  RECOVERY_REQUIRED: "Saved at Checkpoint",
  RECONCILING: "Resuming Safely",
  PAUSED: "Paused",
  SUCCEEDED: "Completed",
  FAILED: "Stopped with Issue",
  STOPPED: "Stopped",
};

function formatStepSummary(step) {
  const out = step.output_json || {};
  if (step.status === "SKIPPED") {
    return "Path not needed for this cycle.";
  }
  switch (step.node_type) {
    case "coc_trigger":
      return `Started via ${out.mode === "interval" ? "Automatic Schedule" : "Manual Trigger"}.`;
    case "coc_locate_collectors": {
      const list = Array.isArray(out.collectors) ? out.collectors : [];
      if (!list.length) return "Scanned village — no Elixir Collectors found.";
      const details = list
        .map((c) => `${c.name || "Collector"} (${c.fill_pct ?? 0}% full)`)
        .join(" · ");
      return `Found ${out.collectorCount} collector(s): ${details}`;
    }
    case "coc_check_collector_full":
      return out.isFull
        ? `Ready! ${out.fullCollectorCount} collector(s) are ≥ ${out.thresholdPct}% full → Collecting now.`
        : `Highest fill is ${out.maxFillPct ?? 0}% (below ${out.thresholdPct}%) → Waiting before checking again.`;
    case "coc_harvest_elixir":
      if (out.storageFull) {
        return "Village Elixir Storage is full — reset or spend Elixir to collect more.";
      }
      return `Harvested +${Number(out.totalHarvested || 0).toLocaleString()} Elixir into Storage (Total: ${Number(out.newElixir || 0).toLocaleString()} / ${Number(out.elixirStorageCap || 7000).toLocaleString()}).`;
    case "coc_delay":
      return `Waiting ${Math.round((out.delayMs || 5000) / 1000)} seconds before next check.`;
    case "coc_repeat":
      return out.__control === "REPEAT"
        ? `Repeating loop (Cycle ${(out.nextIteration || 1)} of ${out.maxIterations || 10}).`
        : `Finished all ${out.maxIterations || 10} loop cycles.`;
    default:
      return step.status === "RUNNING" ? "Working on this step..." : "Step completed.";
  }
}

function formatEventDescription(ev) {
  const p = ev.payload_json || {};
  switch (ev.event_type) {
    case "run.created":
      return "Workflow queued for execution.";
    case "run.started":
      return "Background worker started running your workflow.";
    case "step.started":
      return `Started "${p.displayName || STEP_TITLES[p.nodeType] || "step"}".`;
    case "step.succeeded":
      if (p.nodeType === "coc_harvest_elixir" && p.outputSummary?.totalHarvested > 0) {
        return `Collected +${Number(p.outputSummary.totalHarvested).toLocaleString()} Elixir into Village Storage!`;
      }
      return `Completed "${p.displayName || STEP_TITLES[p.nodeType] || "step"}".`;
    case "step.skipped":
      return "Skipped alternate branch path.";
    case "run.timer_scheduled":
      return `Paused cleanly for ${Math.round((p.delayMs || 5000) / 1000)}s wait timer.`;
    case "run.timer_resumed":
      return "Timer finished — continuing workflow.";
    case "agent.disconnected":
      return "Wi-Fi lost — saved progress safely until connection returns.";
    case "agent.reconnected":
      return "Wi-Fi restored — resuming from saved step.";
    case "worker.crashed":
      return "Worker interrupted — progress safely saved in database.";
    case "run.recovery_started":
      return `Recovered seamlessly! Skipped already-completed steps and resumed at "${STEP_TITLES[p.resumedAtNodeId] || p.resumedAtNodeId}".`;
    case "action.intent_created":
      return "Locked harvest action to prevent double-clicking.";
    case "action.reconciled":
      return "Verified village state so no action is repeated.";
    case "action.executed":
      return `Transferred +${Number(p.totalHarvested || 0).toLocaleString()} Elixir to Village Storage.`;
    case "safety.rejected":
      return `Safety Guard blocked action: ${p.reason || "Zero-Gem-Spend Lock"}`;
    case "run.completed":
      return "Automation finished successfully!";
    case "run.failed":
      return `Stopped: ${p.error || "Unexpected issue"}`;
    default:
      return ev.event_type.replace(/\./g, " ");
  }
}

export default function WorkflowStudio() {
  const { player, worker, latestRun, autoMonitor, setPaywallOpen, restartWorker, fetchGameState, stopAutoMonitor } = useStudio();
  const [workflow, setWorkflow] = useState(null);
  const [workflows, setWorkflows] = useState([]);
  const [activeRun, setActiveRun] = useState(null);
  const [steps, setSteps] = useState([]);
  const [events, setEvents] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [nodeStatuses, setNodeStatuses] = useState({});
  const [starting, setStarting] = useState(false);

  const esRef = useRef(null);
  const lastSeqRef = useRef(0);

  const computeNodeStatuses = useCallback((runObj, stepRows) => {
    const map = {};
    const curIter = Number(runObj?.iteration_index || 0);
    for (const s of stepRows || []) {
      if (Number(s.iteration_index || 0) === curIter || !map[s.node_id]) {
        map[s.node_id] = {
          status: s.status,
          attempt: s.attempt,
          iterationIndex: s.iteration_index,
          output: s.output_json,
          recovered: Boolean(runObj?.lease_version > 1 && s.status === "SUCCEEDED"),
        };
      }
    }
    if (
      runObj?.current_node_id &&
      ["RUNNING", "WAITING_TIMER", "WAITING_AGENT", "RECOVERY_REQUIRED", "RECONCILING"].includes(
        runObj.status
      )
    ) {
      map[runObj.current_node_id] = {
        ...(map[runObj.current_node_id] || {}),
        status: runObj.status === "RUNNING" ? "RUNNING" : runObj.status,
      };
    }
    setNodeStatuses(map);
  }, []);

  const loadRunSnapshot = useCallback(
    async (runId) => {
      if (!runId) return;
      try {
        const res = await fetch(`${API}/runs/${runId}`);
        if (!res.ok) return;
        const data = await res.json();
        setActiveRun(data.run);
        setSteps(data.steps || []);
        setEvents(data.events || []);
        if (data.events?.length) {
          lastSeqRef.current = data.events[data.events.length - 1].sequence;
        }
        computeNodeStatuses(data.run, data.steps || []);
        if (data.run?.status === "SUCCEEDED") {
          fetchGameState();
        }
      } catch {
        // ignore
      }
    },
    [computeNodeStatuses, fetchGameState]
  );

  const loadWorkflows = useCallback(async () => {
    try {
      const defRes = await fetch(`${API}/workflows/default`);
      const defWf = await defRes.json();
      const listRes = await fetch(`${API}/workflows`);
      const list = await listRes.json();
      setWorkflows(Array.isArray(list) ? list : []);
      setWorkflow((prev) => prev || defWf);

      if (defWf?.id) {
        const runsRes = await fetch(`${API}/workflows/${defWf.id}/runs`);
        const runs = await runsRes.json();
        if (Array.isArray(runs) && runs.length > 0) {
          await loadRunSnapshot(runs[0].id);
        }
      }
    } catch (err) {
      toast("error", "Failed to load workflows", err.message);
    }
  }, [loadRunSnapshot]);

  // Subscribe to SSE for activeRun (depend ONLY on activeRun.id so status changes never reconnect SSE!)
  useEffect(() => {
    const runId = activeRun?.id;
    if (!runId) return;
    esRef.current?.close();

    const connectSSE = () => {
      const es = new EventSource(
        `${API}/runs/${runId}/events?afterSequence=${lastSeqRef.current}`
      );
      esRef.current = es;

      const handleAnyEvent = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (parsed.sequence > lastSeqRef.current) {
            lastSeqRef.current = parsed.sequence;
          }
          setEvents((prev) => {
            if (prev.some((p) => p.sequence === parsed.sequence)) return prev;
            return [...prev, parsed];
          });
          loadRunSnapshot(runId);
        } catch {
          // ignore
        }
      };

      [
        "run.created",
        "run.started",
        "step.started",
        "step.succeeded",
        "step.skipped",
        "run.timer_scheduled",
        "run.timer_resumed",
        "agent.disconnected",
        "agent.reconnected",
        "worker.crashed",
        "run.recovery_started",
        "action.intent_created",
        "action.reconciled",
        "action.executed",
        "safety.rejected",
        "run.paused",
        "run.resumed",
        "run.stopped",
        "run.completed",
        "run.failed",
      ].forEach((evtName) => es.addEventListener(evtName, handleAnyEvent));

      es.onerror = () => {
        es.close();
        setTimeout(() => {
          connectSSE();
        }, 2500);
      };
    };

    connectSSE();

    const poll = setInterval(() => {
      loadRunSnapshot(runId);
    }, 1000);

    return () => {
      esRef.current?.close();
      clearInterval(poll);
    };
  }, [activeRun?.id, loadRunSnapshot]);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  // Automatically follow new runs spawned by the Automatic Interval scheduler
  useEffect(() => {
    if (
      latestRun?.id &&
      workflow?.id &&
      latestRun.workflow_id === workflow.id &&
      latestRun.id !== activeRun?.id
    ) {
      lastSeqRef.current = 0;
      loadRunSnapshot(latestRun.id);
    }
  }, [latestRun?.id, latestRun?.workflow_id, workflow?.id, activeRun?.id, loadRunSnapshot]);

  const handleSave = useCallback(
    async (graph) => {
      if (!workflow) return;
      try {
        const res = await fetch(`${API}/workflows/${workflow.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ graph }),
        });
        const updated = await res.json();
        setWorkflow(updated);
        toast("success", "Design Saved", "Your automation workflow is ready to run.");
      } catch (err) {
        toast("error", "Save failed", err.message);
      }
    },
    [workflow]
  );

  const handleCreateCustom = useCallback(async () => {
    const name = window.prompt("Name your new automation workflow:", "My Custom Village Automation");
    if (!name || !name.trim()) return;
    try {
      const starterGraph = {
        schemaVersion: 1,
        settings: { maxIterations: 10 },
        nodes: [
          {
            id: "step_start",
            type: "coc_trigger",
            position: { x: 140, y: 200 },
            data: {
              nodeName: "coc_trigger",
              displayName: "Trigger (Manual / Interval)",
              hasTarget: false,
              hasSource: true,
              outputs: ["out"],
              params: { mode: "manual", intervalSeconds: "10" },
            },
          },
        ],
        edges: [],
      };
      const res = await fetch(`${API}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), graph: starterGraph }),
      });
      const created = await res.json();
      setWorkflows((prev) => [...prev, created]);
      setWorkflow({ ...created, _reloadKey: Date.now() });
      setActiveRun(null);
      setSteps([]);
      setEvents([]);
      setNodeStatuses({});
      toast("success", "Blank Workflow Created", "Drag blocks from the left palette to build your flow!");
    } catch (err) {
      toast("error", "Failed to create workflow", err.message);
    }
  }, []);

  const handleResetDefault = useCallback(async () => {
    try {
      const res = await fetch(`${API}/workflows/default/reset`, { method: "POST" });
      const resetWf = await res.json();
      setWorkflow({ ...resetWf, _reloadKey: Date.now() });
      setNodeStatuses({});
      toast("success", "Reset to Auto Elixir Harvester", "Default collector workflow restored");
    } catch (err) {
      toast("error", "Reset failed", err.message);
    }
  }, []);

  const handleRunWorkflow = useCallback(async () => {
    if (!workflow || starting) return;

    const isPro = player?.subscription_tier === "pro" && player?.subscription_active;
    if (!isPro) {
      setPaywallOpen(true);
      return;
    }

    setStarting(true);
    try {
      const res = await fetch(`${API}/workflows/${workflow.id}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph: workflow.graph }),
      });
      const data = await res.json();

      if (res.status === 403 && data.code === "PRO_SUBSCRIPTION_REQUIRED") {
        setPaywallOpen(true);
        return;
      }
      if (!res.ok) {
        toast("error", "Check Your Workflow", (data.errors || [data.message || data.error]).join(" "));
        return;
      }

      lastSeqRef.current = 0;
      setEvents([]);
      setSteps([]);
      setNodeStatuses({});
      setDrawerOpen(true);
      await loadRunSnapshot(data.runId);
      toast("success", "Automation Started", "Watch each block light up as it runs!");
    } catch (err) {
      toast("error", "Failed to start", err.message);
    } finally {
      setStarting(false);
    }
  }, [workflow, starting, player, setPaywallOpen, loadRunSnapshot]);

  const handleRunControl = useCallback(
    async (action) => {
      if (!activeRun?.id) return;
      try {
        const res = await fetch(`${API}/runs/${activeRun.id}/${action}`, { method: "POST" });
        if (res.ok) {
          toast("info", `Automation ${action}d`);
          loadRunSnapshot(activeRun.id);
        }
      } catch (err) {
        toast("error", `Failed to ${action}`, err.message);
      }
    },
    [activeRun?.id, loadRunSnapshot]
  );

  const isRunningActive =
    activeRun && !["SUCCEEDED", "FAILED", "STOPPED"].includes(activeRun.status);

  const harvestStep = steps.find((s) => s.node_type === "coc_harvest_elixir" && s.status === "SUCCEEDED");
  const liveBannerText = !activeRun
    ? "Drag blocks on the left, adjust thresholds right inside each card, and press ▶ Run Workflow."
    : activeRun.status === "SUCCEEDED"
    ? harvestStep?.output_json?.storageFull
      ? "⚠️ Completed, but Village Elixir Storage was already full! Click 'Reset Storage (1,200)' on the Village tab and run again."
      : harvestStep?.output_json?.totalHarvested > 0
      ? `✅ Success! Harvested +${Number(harvestStep.output_json.totalHarvested).toLocaleString()} Elixir into Village Storage.`
      : "✅ Workflow completed!"
    : activeRun.status === "WAITING_TIMER"
    ? "⏳ Waiting on timer before checking collectors again..."
    : activeRun.status === "WAITING_AGENT"
    ? "📡 Paused because Wi-Fi is cut — will auto-resume when Wi-Fi returns."
    : activeRun.status === "RECOVERY_REQUIRED"
    ? "💥 Worker crashed — your progress is safely saved! Restart worker to resume."
    : activeRun.current_node_id
    ? `⚡ Running: ${STEP_TITLES[steps.find((s) => s.node_id === activeRun.current_node_id)?.node_type] || activeRun.current_node_id}...`
    : "⚡ Running your automation...";

  return (
    <div className="studio-layout">
      {/* No-Code Studio Toolbar */}
      <div className="studio-toolbar">
        <div className="studio-wf-meta">
          <span className="studio-wf-badge">NO-CODE STUDIO</span>
          <select
            className="clash-select"
            value={workflow?.id || ""}
            onChange={(e) => {
              const found = workflows.find((w) => w.id === e.target.value);
              if (found) {
                setWorkflow({ ...found, _reloadKey: Date.now() });
                setNodeStatuses({});
              }
            }}
          >
            {workflows.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button className="clash-btn clash-btn-stone" onClick={handleCreateCustom}>
            + New Blank Workflow
          </button>
        </div>

        <div className="studio-actions">
          <button
            className="clash-btn clash-btn-gold"
            onClick={handleRunWorkflow}
            disabled={starting || !workflow}
          >
            {starting ? "⏳ Starting..." : "▶ Run Workflow"}
          </button>

          {autoMonitor?.armed && autoMonitor.workflowId === workflow?.id && (
            <button
              className="clash-btn clash-btn-crimson"
              onClick={() => stopAutoMonitor(workflow.id)}
              title="Stop automatic interval runs"
            >
              ■ Stop Auto ({autoMonitor.intervalSeconds}s)
            </button>
          )}

          {isRunningActive && (
            <>
              {activeRun.status === "PAUSED" ? (
                <button className="clash-btn clash-btn-pro" onClick={() => handleRunControl("resume")}>
                  ▶ Resume
                </button>
              ) : (
                <button className="clash-btn clash-btn-stone" onClick={() => handleRunControl("pause")}>
                  ⏸ Pause
                </button>
              )}
              <button className="clash-btn clash-btn-crimson" onClick={() => handleRunControl("stop")}>
                ■ Stop
              </button>
            </>
          )}

          <button className="clash-btn clash-btn-stone" onClick={handleResetDefault}>
            ↺ Reset Default
          </button>

          <button
            className={`clash-btn ${drawerOpen ? "clash-btn-pro" : "clash-btn-stone"}`}
            onClick={() => setDrawerOpen((v) => !v)}
          >
            📜 Activity ({events.length})
          </button>
        </div>
      </div>

      {/* Plain-English Live Status Strip */}
      <div className={`studio-status-strip status-${activeRun?.status || "IDLE"}`}>
        <span>{liveBannerText}</span>
        <span className="studio-elixir-pill">
          ⚗️ Village Elixir: <strong>{Number(player?.elixir || 0).toLocaleString()} / {Number(player?.elixir_storage_cap || 11500).toLocaleString()}</strong>
        </span>
      </div>

      {/* Main Canvas + No-Code Activity Drawer */}
      <div className="studio-workspace">
        <div className="studio-canvas-wrap">
          <ClashAnimatedBackdrop />
          {workflow ? (
            <WorkflowCanvas
              key={`${workflow.id}-${workflow._reloadKey || ""}`}
              workflow={workflow}
              nodeStatuses={nodeStatuses}
              onSave={handleSave}
              onGraphChange={(nextGraph) =>
                setWorkflow((prev) => (prev ? { ...prev, graph: nextGraph } : prev))
              }
            />
          ) : (
            <div className="studio-loading">Loading No-Code Studio...</div>
          )}
        </div>

        {drawerOpen && (
          <aside className="recovery-drawer">
            <div className="drawer-header">
              <div>
                <h3>Live Activity &amp; Crash Recovery</h3>
                {activeRun ? (
                  <div className="drawer-run-meta">
                    <span className={`run-badge status-${activeRun.status}`}>
                      {RUN_STATUS_LABELS[activeRun.status] || activeRun.status}
                    </span>
                    {activeRun.lease_version > 1 && (
                      <span style={{ color: "#38bdf8", fontWeight: 700 }}>
                        ✓ Crash-Recovered
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="drawer-run-meta">Click ▶ Run Workflow to begin</div>
                )}
              </div>
              <button className="clash-close-btn" onClick={() => setDrawerOpen(false)}>✕</button>
            </div>

            {!worker?.alive && (
              <div className="drawer-alert-crash">
                <div>
                  <strong>💥 Background Worker Offline</strong>
                  <p>Your progress is saved safely. Restart the worker to continue right where it stopped.</p>
                </div>
                <button className="clash-mini-btn" onClick={restartWorker}>↻ Restart Worker</button>
              </div>
            )}

            <div className="drawer-scroll">
              {/* Plain-English Step Progress */}
              <div className="drawer-section">
                <div className="drawer-section-title">
                  Step Progress ({steps.length})
                </div>
                {steps.length === 0 ? (
                  <div className="drawer-empty">
                    Each block’s progress and collected Elixir will appear here in plain English.
                  </div>
                ) : (
                  steps.map((s) => (
                    <div key={s.id} className={`step-card step-${s.status}`}>
                      <div className="step-card-top">
                        <strong>{STEP_TITLES[s.node_type] || s.node_type}</strong>
                        <span className={`step-badge status-${s.status}`}>
                          {s.status === "SUCCEEDED"
                            ? "Done"
                            : s.status === "SKIPPED"
                            ? "Skipped"
                            : s.status === "RUNNING"
                            ? "Running"
                            : s.status}
                        </span>
                      </div>
                      <div className="step-card-summary">{formatStepSummary(s)}</div>
                      {activeRun?.lease_version > 1 && s.status === "SUCCEEDED" && (
                        <div className="checkpoint-tag">
                          ✓ Saved safely — not repeated after recovery
                        </div>
                      )}
                      {s.error_json?.message && (
                        <div className="step-error">{s.error_json.message}</div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Plain-English Activity Timeline */}
              <div className="drawer-section">
                <div className="drawer-section-title">
                  Timeline ({events.length})
                </div>
                <div className="event-feed">
                  {events.map((ev) => (
                    <div key={ev.id || ev.sequence} className={`event-row event-${ev.event_type.replace(/\./g, "_")}`}>
                      <span className="ev-seq">#{ev.sequence}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="ev-payload">
                          {formatEventDescription(ev)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
