import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useStudio } from "../context/StudioContext";

const GAME_URL =
  process.env.REACT_APP_GAME_URL ||
  (window.location.port === "3000" ? "http://localhost:3001/game/" : "/game/");

export default function VillageHome() {
  const navigate = useNavigate();
  const {
    player,
    worker,
    latestRun,
    collectElixir,
    setCollectorPreset,
    toggleOffline,
    toggleWifi,
    restartWorker,
  } = useStudio();
  const [hudMinimized, setHudMinimized] = useState(false);

  const collectors = Array.isArray(player?.collectors) ? player.collectors : [];
  const isOffline = Boolean(player?.is_offline);
  const wifiDown = Boolean(player?.wifi_disconnected);
  const elixirPct = player?.elixir_storage_cap
    ? Math.min(100, Math.round((Number(player.elixir || 0) / Number(player.elixir_storage_cap)) * 100))
    : 0;

  return (
    <div className="village-stage">
      {/* Real Clash of Clans Phaser Game Testbed (merged from cocgame) */}
      <iframe
        title="Clash of Clans Village"
        src={GAME_URL}
        className={`village-iframe ${isOffline ? "is-offline-dimmed" : ""}`}
        allow="autoplay"
      />

      {/* Offline Mode Overlay (locks manual player input while keeping live village visible) */}
      {isOffline && (
        <div className="offline-overlay-lock" data-testid="offline-overlay">
          <div className="offline-banner">
            <div className="offline-pulse" />
            <div>
              <div className="offline-title">🌙 Offline Mode Active — Viewing Live Village</div>
              <div className="offline-sub">
                Manual player taps are locked. Background worker automation continues harvesting collectors in real time.
              </div>
            </div>
            <button className="clash-btn clash-btn-gold" onClick={toggleOffline}>
              Go Online
            </button>
          </div>
        </div>
      )}

      {/* Wi-Fi Disconnect Banner */}
      {wifiDown && (
        <div className="wifi-banner">
          <span>📡 Wi-Fi Disconnected — Automation paused safely at PostgreSQL checkpoint</span>
          <button className="clash-mini-btn" onClick={toggleWifi}>Restore Wi-Fi</button>
        </div>
      )}

      {/* Worker Crash Alert */}
      {!worker?.alive && (
        <div className="worker-crash-banner">
          <span>💥 Background Worker Terminated — Pending runs preserved in PostgreSQL</span>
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
          <span style={{ fontSize: 11, color: "var(--clash-muted)" }}>
            {hudMinimized ? "▲ Expand" : "▼ Collapse"}
          </span>
        </div>

        {!hudMinimized && (
          <div className="hud-dock-body">
            {/* Resource Balances */}
            <div className="resource-grid">
              <div className="res-card res-gold">
                <span className="res-label">Gold</span>
                <span className="res-val">{Number(player?.gold || 0).toLocaleString()}</span>
              </div>
              <div className="res-card res-elixir">
                <span className="res-label">Elixir Storage ({elixirPct}%)</span>
                <span className="res-val">
                  {Number(player?.elixir || 0).toLocaleString()} / {Number(player?.elixir_storage_cap || 6000).toLocaleString()}
                </span>
              </div>
              <div className="res-card res-gems">
                <span className="res-label">Gems (0-Spend Lock)</span>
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
                return (
                  <div key={c.id} className="collector-row">
                    <div className="collector-meta">
                      <span>
                        <strong>{c.name || c.id}</strong>{" "}
                        <small style={{ color: "var(--clash-muted)" }}>({c.x}, {c.y})</small>
                      </span>
                      <span className={pct >= 90 ? "pct-full" : "pct-norm"}>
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

            {/* Active Automation Run Pill + Demo Presets */}
            <div className="hud-dock-actions">
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("full")}
                title="Set collectors to 95% full so Check Full takes TRUE branch"
              >
                Fill Collectors (95%)
              </button>
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("half")}
                title="Set collectors to 50% so Check Full takes FALSE -> Wait 5s -> Repeat branch"
              >
                Set 50% (Wait Loop)
              </button>
              <button
                className="clash-btn clash-btn-stone"
                style={{ fontSize: 11, padding: "5px 9px" }}
                onClick={() => setCollectorPreset("reset_storage")}
                title="Empty Elixir Storage back to 1,200 / 7,000 so auto-harvest has room"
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

            {latestRun && (
              <div className="hud-run-status" onClick={() => navigate("/create-workflow")}>
                <span>Latest Run:</span>
                <span className={`run-badge status-${latestRun.status}`}>{latestRun.status}</span>
                {latestRun.current_node_id && (
                  <span style={{ fontSize: 11, color: "var(--clash-muted)" }}>
                    @ {latestRun.current_node_id}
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
