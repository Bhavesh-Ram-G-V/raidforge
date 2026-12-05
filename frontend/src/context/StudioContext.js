import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { toast } from "../components/ToastNotification";

const StudioContext = createContext(null);
export const API = process.env.REACT_APP_API_URL || "/api";

export function StudioProvider({ children }) {
  const [player, setPlayer] = useState(null);
  const [worker, setWorker] = useState({ alive: false, activeWorker: null, recentWorkers: [] });
  const [latestRun, setLatestRun] = useState(null);
  const [autoMonitor, setAutoMonitor] = useState({ armed: false });
  const [loading, setLoading] = useState(true);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [changeAlert, setChangeAlert] = useState(null);

  const prevPlayerRef = useRef(null);
  const alertTimerRef = useRef(null);

  const applyPlayerAndTrackDelta = useCallback((nextPlayer, reason = "update") => {
    if (!nextPlayer) return;
    const prev = prevPlayerRef.current;

    if (prev) {
      const elixirDelta = Number(nextPlayer.elixir || 0) - Number(prev.elixir || 0);
      const goldDelta = Number(nextPlayer.gold || 0) - Number(prev.gold || 0);
      const gemsDelta = Number(nextPlayer.gems || 0) - Number(prev.gems || 0);

      const prevCols = Array.isArray(prev.collectors) ? prev.collectors : [];
      const nextCols = Array.isArray(nextPlayer.collectors) ? nextPlayer.collectors : [];
      const collectorDeltas = {};
      let anyCollectorChanged = false;
      nextCols.forEach((nc) => {
        const pc = prevCols.find((p) => p.id === nc.id);
        if (pc) {
          const d = Number(nc.current_elixir || 0) - Number(pc.current_elixir || 0);
          if (Math.abs(d) >= 1) {
            collectorDeltas[nc.id] = d;
            anyCollectorChanged = true;
          }
        }
      });

      if (elixirDelta !== 0 || goldDelta !== 0 || gemsDelta !== 0 || anyCollectorChanged || reason === "elixir_harvested") {
        setChangeAlert({
          elixirDelta,
          goldDelta,
          gemsDelta,
          collectorDeltas,
          reason,
          at: Date.now(),
        });
        if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
        alertTimerRef.current = setTimeout(() => setChangeAlert(null), 9000);
      }
    }

    prevPlayerRef.current = nextPlayer;
    setPlayer(nextPlayer);
  }, []);

  const fetchGameState = useCallback(async () => {
    try {
      const res = await fetch(`${API}/game/state`);
      if (res.ok) {
        const data = await res.json();
        if (data.player) applyPlayerAndTrackDelta(data.player, "fetch");
        if (data.worker) setWorker(data.worker);
        setLatestRun(data.latestRun || null);
        if (data.autoMonitor) setAutoMonitor(data.autoMonitor);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoading(false);
    }
  }, [applyPlayerAndTrackDelta]);

  useEffect(() => {
    fetchGameState();
    let es = null;
    let retryTimer = null;

    const connect = () => {
      es = new EventSource(`${API}/game/events`);
      es.addEventListener("game_state", (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.player) applyPlayerAndTrackDelta(data.player, data.reason || "sse");
          if (data.worker) setWorker(data.worker);
          if (data.latestRun !== undefined) setLatestRun(data.latestRun);
          if (data.autoMonitor) setAutoMonitor(data.autoMonitor);
        } catch {
          // ignore
        }
      });
      es.onerror = () => {
        es?.close();
        retryTimer = setTimeout(connect, 2500);
      };
    };
    connect();

    const onVisibility = () => {
      if (!document.hidden) fetchGameState();
    };
    const onBrowserOffline = () => {
      setBrowserOffline(true);
      toast("warning", "Device / Browser Wi-Fi Disconnected", "Server worker continues safely — reconnecting...");
    };
    const onBrowserOnline = () => {
      setBrowserOffline(false);
      toast("success", "Connection Restored!", "Syncing latest village & automation progress...");
      fetchGameState();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("offline", onBrowserOffline);
    window.addEventListener("online", onBrowserOnline);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("offline", onBrowserOffline);
      window.removeEventListener("online", onBrowserOnline);
      es?.close();
      if (retryTimer) clearTimeout(retryTimer);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, [fetchGameState, applyPlayerAndTrackDelta]);

  const toggleOffline = useCallback(async () => {
    try {
      const res = await fetch(`${API}/game/offline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOffline: !player?.is_offline }),
      });
      const data = await res.json();
      if (data.player) {
        applyPlayerAndTrackDelta(data.player, "offline_toggle");
        toast(
          data.player.is_offline ? "info" : "success",
          data.player.is_offline ? "Offline Mode Active" : "Back Online",
          data.player.is_offline
            ? "Manual village input locked — background automation continues!"
            : "Manual player controls unlocked."
        );
      }
    } catch (err) {
      toast("error", "Failed to toggle offline mode", err.message);
    }
  }, [player?.is_offline, applyPlayerAndTrackDelta]);

  const toggleSubscription = useCallback(
    async (forcePro = null) => {
      try {
        const nextTier =
          forcePro === true
            ? "pro"
            : forcePro === false
            ? "free"
            : player?.subscription_tier === "pro"
            ? "free"
            : "pro";
        const res = await fetch(`${API}/player/subscription`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tier: nextTier }),
        });
        const data = await res.json();
        if (data.player) {
          applyPlayerAndTrackDelta(data.player, "subscription");
          setPaywallOpen(false);
          toast(
            data.player.subscription_tier === "pro" ? "success" : "info",
            data.player.subscription_tier === "pro"
              ? "Pro Commander Unlocked!"
              : "Switched to Free Plan",
            data.player.subscription_tier === "pro"
              ? "Background workflows & crash auto-resume enabled."
              : "Background automation is gated behind Pro."
          );
        }
      } catch (err) {
        toast("error", "Subscription update failed", err.message);
      }
    },
    [player?.subscription_tier, applyPlayerAndTrackDelta]
  );

  const toggleWifi = useCallback(async () => {
    try {
      const nextDisconnected = !player?.wifi_disconnected;
      const res = await fetch(`${API}/chaos/wifi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disconnected: nextDisconnected }),
      });
      const data = await res.json();
      if (data.player) {
        applyPlayerAndTrackDelta(data.player, "wifi_toggle");
        toast(
          nextDisconnected ? "warning" : "success",
          nextDisconnected ? "📡 Wi-Fi Disconnected!" : "📡 Wi-Fi Restored!",
          nextDisconnected
            ? "Active runs paused safely at PostgreSQL checkpoint."
            : "Worker will auto-resume from last checkpoint."
        );
      }
    } catch (err) {
      toast("error", "Wi-Fi toggle failed", err.message);
    }
  }, [player?.wifi_disconnected, applyPlayerAndTrackDelta]);

  const killWorker = useCallback(async () => {
    try {
      const res = await fetch(`${API}/chaos/kill-worker`, { method: "POST" });
      const data = await res.json();
      toast(
        "warning",
        "💥 Worker Process Killed!",
        data.impactedRuns?.length
          ? `${data.impactedRuns.length} run(s) saved at checkpoint for recovery.`
          : "Worker terminated. Restart worker to see boot recovery."
      );
      setTimeout(fetchGameState, 600);
    } catch (err) {
      toast("error", "Kill worker failed", err.message);
    }
  }, [fetchGameState]);

  const restartWorker = useCallback(async () => {
    try {
      const res = await fetch(`${API}/chaos/restart-worker`, { method: "POST" });
      const data = await res.json();
      if (data.alreadyRunning) {
        toast("info", "Worker already running", data.worker?.worker_id || "");
      } else {
        toast("success", "🔄 Worker Restarted!", "Recovering interrupted runs from saved checkpoint...");
      }
      setTimeout(fetchGameState, 800);
    } catch (err) {
      toast("error", "Restart worker failed", err.message);
    }
  }, [fetchGameState]);

  const collectElixir = useCallback(
    async (collectorId = null) => {
      try {
        const res = await fetch(`${API}/game/collect`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ collectorId }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast("warning", "Action Blocked", data.error || "Cannot collect right now");
          return;
        }
        if (data.player) applyPlayerAndTrackDelta(data.player, "manual_collect");
        toast("success", `Collected +${data.harvested || 0} Elixir`, "Transferred to Elixir Storage");
      } catch (err) {
        toast("error", "Collection failed", err.message);
      }
    },
    [applyPlayerAndTrackDelta]
  );

  const setCollectorPreset = useCallback(
    async (preset) => {
      try {
        const res = await fetch(`${API}/game/collectors/preset`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preset }),
        });
        const data = await res.json();
        if (data.player) {
          applyPlayerAndTrackDelta(data.player, `preset_${preset}`);
          toast("info", `Village Updated`, "PostgreSQL & Phaser Village synced");
        }
      } catch (err) {
        toast("error", "Preset update failed", err.message);
      }
    },
    [applyPlayerAndTrackDelta]
  );

  const stopAutoMonitor = useCallback(async (workflowId) => {
    if (!workflowId) return;
    try {
      await fetch(`${API}/workflows/${workflowId}/interval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ armed: false }),
      });
      setAutoMonitor({ armed: false });
      toast("info", "Auto-Monitor Stopped", "Background interval harvesting paused.");
    } catch (err) {
      toast("error", "Failed to stop auto-monitor", err.message);
    }
  }, []);

  return (
    <StudioContext.Provider
      value={{
        player,
        worker,
        latestRun,
        autoMonitor,
        loading,
        browserOffline,
        changeAlert,
        paywallOpen,
        setPaywallOpen,
        fetchGameState,
        toggleOffline,
        toggleSubscription,
        toggleWifi,
        killWorker,
        restartWorker,
        collectElixir,
        setCollectorPreset,
        stopAutoMonitor,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error("useStudio must be used inside StudioProvider");
  return ctx;
}
