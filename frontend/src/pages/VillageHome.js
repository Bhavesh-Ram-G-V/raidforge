import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useStudio } from "../context/StudioContext";

const GAME_URL =
  process.env.REACT_APP_GAME_URL ||
  (window.location.port === "3000" ? "http://localhost:3001/game/" : "/game/");

const STEP_CALLOUTS = {
  coc_trigger: {
    title: "⚔️ Agent Starting",
    detail: "Initializing automated village check...",
    target: "collectors",
  },
  coc_locate_collectors: {
    title: "🔭 Agent Scanning Miners",
    detail: "Locating Elixir Collectors at (17, 4) & (21, 7)",
    target: "collectors",
  },
  coc_check_collector_full: {
    title: "⚖️ Agent Checking Fill %",
    detail: "Verifying if collectors reached ≥ 90% capacity",
    target: "collectors",
  },
  coc_harvest_elixir: {
    title: "⚗️ Agent Harvesting Elixir!",
    detail: "Collecting Elixir from miners into Storage (0 Gems)",
    target: "both",
  },
  coc_delay: {
    title: "⏳ Agent Waiting Timer",
    detail: "Waiting before next collector scan...",
    target: "collectors",
  },
  coc_repeat: {
    title: "🔁 Agent Looping Back",
    detail: "Starting next automation cycle...",
    target: "collectors",
  },
};

export default function VillageHome() {
  const navigate = useNavigate();
  const {
    player,
    worker,
    latestRun,
    autoMonitor,
    browserOffline,
    changeAlert,
    collectElixir,
    setCollectorPreset,
    stopAutoMonitor,
    toggleOffline,
    toggleWifi,
    restartWorker,
  } = useStudio();
  const [hudMinimized, setHudMinimized] = useState(false);

  const collectors = Array.isArray(player?.collectors) ? player.collectors : [];
  const isOffline = Boolean(player?.is_offline);
  const wifiDown = Boolean(player?.wifi_disconnected);
  const elixirPct = player?.elixir_storage_cap
    ? Math.min(
        100,
        Math.round((Number(player.elixir || 0) / Number(player.elixir_storage_cap)) * 100)
      )
    : 0;

  const isRunActive =
    latestRun &&
    ["QUEUED", "RUNNING", "WAITING_TIMER", "WAITING_AGENT", "RECOVERY_REQUIRED", "RECONCILING"].includes(
      latestRun.status
    );
  const activeStepType =
    latestRun?.currentStep?.node_type ||
    (latestRun?.current_node_id === "node_locate"
      ? "coc_locate_collectors"
      : latestRun?.current_node_id === "node_check"
      ? "coc_check_collector_full"
      : latestRun?.current_node_id === "node_harvest"
      ? "coc_harvest_elixir"
      : latestRun?.current_node_id === "node_delay"
      ? "coc_delay"
      : latestRun?.current_node_id === "node_repeat"
      ? "coc_repeat"
      : "coc_trigger");

  const activeCallout = isRunActive ? STEP_CALLOUTS[activeStepType] || STEP_CALLOUTS.coc_trigger : null;
  const colDeltaEntries = Object.entries(changeAlert?.collectorDeltas || {});
  const anyCollectorDropped = colDeltaEntries.some(([, d]) => d < 0);
  const anyCollectorTickedUp = colDeltaEntries.some(([, d]) => d > 0);
  const showStorageArrow =
    (activeCallout && activeCallout.target === "both") ||
    (changeAlert && changeAlert.elixirDelta !== 0);
  const showCollectorArrow = Boolean(activeCallout) || colDeltaEntries.length > 0;

  return (
    <div className="village-stage">
      {/* Real Clash of Clans Phaser Game Testbed */}
      <iframe
        title="Clash of Clans Village"
        src={GAME_URL}
        className={`village-iframe ${isOffline ? "is-offline-dimmed" : ""}`}
        allow="autoplay"
      />

      {/* ── Live Agent Pointer Arrow 1: Top-Right Game Elixir Storage Bar ── */}
      {showStorageArrow && (
        <div className="agent-arrow-callout arrow-storage-bar" data-testid="agent-storage-arrow">
          <div className="agent-callout-bubble">
            <div className="agent-callout-tag">🤖 AGENT ACTION · STORAGE BAR</div>
            <div className="agent-callout-title">
              {changeAlert?.elixirDelta > 0
                ? `+${changeAlert.elixirDelta.toLocaleString()} Elixir Added!`
                : "Updating Elixir Storage!"}
            </div>
            <div className="agent-callout-sub">
              Bar updated to {Number(player?.elixir || 0).toLocaleString()} /{" "}
              {Number(player?.elixir_storage_cap || 11500).toLocaleString()}
            </div>
          </div>
          <div className="agent-arrow-head arrow-right">➜</div>
        </div>
      )}

      {/* ── Live Agent Pointer Arrow 2: Elixir Collectors in Village ── */}
      {showCollectorArrow && (
        <div className="agent-arrow-callout arrow-collectors-map" data-testid="agent-collector-arrow">
          <div className="agent-callout-bubble">
            <div className="agent-callout-tag">
              {isRunActive
                ? "🤖 WORKER RUNNING LIVE"
                : anyCollectorDropped
                ? "🤖 WORKER HARVESTED"
                : "🤖 WORKER PRODUCING ELIXIR"}
            </div>
            <div className="agent-callout-title">
              {activeCallout
                ? activeCallout.title
                : anyCollectorDropped
                ? "⚗️ Collectors Emptied!"
                : "⚗️ Collectors Filling Up!"}
            </div>
            <div className="agent-callout-sub">
              {activeCallout
                ? activeCallout.detail
                : anyCollectorDropped
                ? "Purple bubbles cleared & loot moved to storage"
                : anyCollectorTickedUp
                ? `Worker added ${colDeltaEntries.map(([, d]) => `+${d}`).join(" / ")} Elixir to collectors`
                : "Collector state synced with PostgreSQL"}
            </div>
          </div>
          <div className="agent-arrow-head arrow-right">➜</div>
          <div className="agent-target-ring" />
        </div>
      )}

      {/* Offline Mode Overlay (locks manual player input while keeping live village visible) */}
      {isOffline && (
        <div className="offline-overlay-lock" data-testid="offline-overlay">
          <div className="offline-banner">
            <div className="offline-pulse" />
            <div>
              <div className="offline-title">🌙 Offline Mode Active — Viewing Live Village</div>
              <div className="offline-sub">
                Manual player taps are locked. Background automation continues harvesting your village in real time.
              </div>
            </div>
            <button className="clash-btn clash-btn-gold" onClick={toggleOffline}>
              Go Online
            </button>
          </div>
        </div>
      )}

      {/* Real Browser Network Drop Banner */}
      {browserOffline && (
        <div className="wifi-banner" style={{ top: 18 }}>
          <span>📡 Device / Browser Network Offline — Server worker continues safely; auto-reconnecting...</span>
        </div>
      )}

      {/* Simulated Chaos Wi-Fi Disconnect Banner */}
      {wifiDown && (
        <div className="wifi-banner">
          <span>📡 Wi-Fi Disconnected — Automation paused safely at PostgreSQL checkpoint</span>
          <button className="clash-mini-btn" onClick={toggleWifi}>Restore Wi-Fi</button>
        </div>
      )}

      {/* Worker Crash Alert */}
      {!worker?.alive && (
        <div className="worker-crash-banner">
          <span>💥 Background Worker Terminated — Progress preserved in PostgreSQL</span>
          <button className="clash-mini-btn" onClick={restartWorker}>↻ Restart Worker</button>
        </div>
      )}

      {/* Live Village Telemetry & Collector Sync Dock */}
      <aside className={`village-hud-dock ${hudMinimized ? "minimized" : ""}`}>
        <div className="hud-dock-header" onClick={() => setHudMinimized((v) => !v)}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span>⚗️</span>
            <strong>Live Village Sync (PostgreSQL)</strong>
          </div>
          <span style={{ fontSize: 11 }}>
            {hudMinimized ? "▲ Expand" : "▼ Collapse"}
          </span>
        </div>

        {!hudMinimized && (
          <div className="hud-dock-body">
            {/* Resource Balances with live Agent Change Pointer */}
            <div className="resource-grid">
              <div className={`res-card res-gold ${changeAlert?.goldDelta ? "res-changed" : ""}`}>
                <span className="res-label">Gold</span>
                <span className="res-val">{Number(player?.gold || 0).toLocaleString()}</span>
                {changeAlert?.goldDelta ? (
                  <span className="delta-chip">
                    ◀ {changeAlert.goldDelta > 0 ? `+${changeAlert.goldDelta}` : changeAlert.goldDelta}
                  </span>
                ) : null}
              </div>

              <div className={`res-card res-elixir ${changeAlert?.elixirDelta > 0 ? "res-changed" : ""}`}>
                <span className="res-label">Elixir ({elixirPct}%)</span>
                <span className="res-val">
                  {Number(player?.elixir || 0).toLocaleString()} / {Number(player?.elixir_storage_cap || 11500).toLocaleString()}
                </span>
                {changeAlert?.elixirDelta > 0 && (
                  <span className="delta-chip delta-elixir">
                    ⬆ +{changeAlert.elixirDelta.toLocaleString()}
                  </span>
                )}
              </div>

              <div className={`res-card res-gems ${changeAlert?.gemsDelta ? "res-changed" : ""}`}>
                <span className="res-label">Gems (0-Lock)</span>
                <span className="res-val">💎 {Number(player?.gems || 0).toLocaleString()}</span>
              </div>
            </div>

            {/* Elixir Collectors Live State */}
            <div className="collector-list">
              <div className="collector-list-title">
                <span>Elixir Collectors ({collectors.length})</span>
                <button
                  className="clash-mini-btn"
                  disabled={isOffline || wifiDown}
                  onClick={() => collectElixir(null)}
                  title={isOffline ? "Locked while offline" : "Manually collect all collectors"}
                >
                  {isOffline ? "🔒 Locked" : "✋ Harvest All"}
                </button>
              </div>
              {collectors.map((c) => {
                const cap = Math.max(1, Number(c.max_capacity || 2000));
                const cur = Number(c.current_elixir || 0);
                const pct = Math.min(100, Math.round((cur / cap) * 100));
                const colDelta = changeAlert?.collectorDeltas?.[c.id];
                return (
                  <div
                    key={c.id}
                    className={`collector-row ${
                      colDelta && colDelta < 0
                        ? "collector-changed"
                        : colDelta && colDelta > 0
                        ? "collector-ticked"
                        : ""
                    }`}
                  >
                    <div className="collector-meta">
                      <span>
                        <strong>{c.name || c.id}</strong>{" "}
                        <small style={{ color: "var(--clash-muted)" }}>({c.x}, {c.y})</small>
                      </span>
                      <span className={pct >= 90 ? "pct-full" : "pct-norm"}>
                        {colDelta && colDelta < 0 && (
                          <span className="inline-arrow-tag">➜ Collected {colDelta.toLocaleString()}! </span>
                        )}
                        {colDelta && colDelta > 0 && (
                          <span className="inline-arrow-up">➜ +{colDelta.toLocaleString()} ⬆ </span>
                        )}
                        {cur.toLocaleString()} / {cap.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="collector-bar-track">
                      <div
                        className={`collector-bar-fill ${pct >= 90 ? "is-full" : ""}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Demo Presets */}
            <div className="hud-dock-actions">
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("full")}
                title="Set collectors to 95% full so Check Full takes YES branch"
              >
                Fill Collectors (95%)
              </button>
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("half")}
                title="Set collectors to 50% so Check Full takes NO -> Wait 5s -> Repeat branch"
              >
                Set 50% (Wait Loop)
              </button>
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("reset_storage")}
                title="Reset Elixir Storage back to 1,200"
              >
                Reset Storage (1,200)
              </button>
              <button
                className="clash-btn clash-btn-gold"
                style={{ fontSize: 11, padding: "5px 9px", marginLeft: "auto" }}
                onClick={() => navigate("/create-workflow")}
              >
                Open Studio →
              </button>
            </div>

            {autoMonitor?.armed && (
              <div className="hud-run-status" style={{ background: "#e7f6ec", borderColor: "#86efac", justifyContent: "space-between" }}>
                <span style={{ color: "#166534", fontWeight: 700 }}>
                  🔄 Auto-Harvest Active (every {autoMonitor.intervalSeconds}s)
                </span>
                <button
                  className="clash-mini-btn"
                  style={{ background: "#fee2e2", color: "#991b1b", borderColor: "#fca5a5" }}
                  onClick={() => stopAutoMonitor(autoMonitor.workflowId)}
                >
                  ■ Stop
                </button>
              </div>
            )}

            {latestRun && (
              <div className="hud-run-status" onClick={() => navigate("/create-workflow")}>
                <span>Latest Run:</span>
                <span className={`run-badge status-${latestRun.status}`}>{latestRun.status}</span>
                {latestRun.currentStep?.node_type && isRunActive && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#8c4114" }}>
                    ➜ {STEP_CALLOUTS[latestRun.currentStep.node_type]?.title || latestRun.current_node_id}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
