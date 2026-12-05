import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useStudio } from "../context/StudioContext";

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    player,
    worker,
    toggleOffline,
    toggleSubscription,
    toggleWifi,
    killWorker,
    restartWorker,
  } = useStudio();

  const isPro = player?.subscription_tier === "pro" && player?.subscription_active;
  const isOffline = Boolean(player?.is_offline);
  const wifiDown = Boolean(player?.wifi_disconnected);

  return (
    <header className="clash-navbar">
      <div className="clash-nav-left">
        <div className="clash-brand" onClick={() => navigate("/")}>
          <span className="clash-brand-crest">⚔️</span>
          <div>
            <div className="clash-brand-title">CLASH AUTOMATION STUDIO</div>
            <div className="clash-brand-sub">Durable Village Automation</div>
          </div>
        </div>

        <nav className="clash-nav-tabs">
          <button
            className={`clash-tab ${location.pathname === "/" ? "active" : ""}`}
            onClick={() => navigate("/")}
          >
            🏰 Village
          </button>
          <button
            className={`clash-tab ${location.pathname === "/create-workflow" ? "active" : ""}`}
            onClick={() => navigate("/create-workflow")}
          >
            ⚡ Create Workflow
          </button>
        </nav>
      </div>

      <div className="clash-nav-right">
        {/* Worker Health & Restart */}
        <div className={`clash-pill ${worker?.alive ? "pill-ok" : "pill-danger"}`}>
          <span className="pill-dot" />
          <span>{worker?.alive ? "Worker Alive" : "Worker Dead"}</span>
          {!worker?.alive && (
            <button
              className="clash-mini-btn"
              onClick={restartWorker}
              title="Restart Background Worker (auto-resumes crashed runs)"
            >
              ↻ Restart
            </button>
          )}
        </div>

        {/* Chaos Demo Controls */}
        <button
          className={`clash-btn ${wifiDown ? "clash-btn-amber" : "clash-btn-stone"}`}
          onClick={toggleWifi}
          title="Chaos Demo: Simulate Wi-Fi disconnect mid-run"
        >
          {wifiDown ? "📡 Restore Wi-Fi" : "📡 Cut Wi-Fi"}
        </button>

        <button
          className="clash-btn clash-btn-crimson"
          onClick={killWorker}
          title="Chaos Demo: Crash/Kill Worker Process mid-step"
        >
          💥 Kill Worker
        </button>

        {/* Go Offline / Online Toggle */}
        <button
          className={`clash-btn ${isOffline ? "clash-btn-gold" : "clash-btn-stone"}`}
          onClick={toggleOffline}
          title="Simulate player going offline while automation runs in background"
        >
          {isOffline ? "🟢 Go Online" : "🌙 Go Offline"}
        </button>

        {/* Pro Subscription Badge / Toggle */}
        <button
          className={`clash-btn ${isPro ? "clash-btn-pro" : "clash-btn-free"}`}
          onClick={() => toggleSubscription()}
          title="Click to toggle Free vs Pro Commander subscription"
        >
          {isPro ? "👑 Pro Commander" : "🔒 Free Plan (Upgrade)"}
        </button>
      </div>
    </header>
  );
}
