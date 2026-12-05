import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { toast } from "../components/ToastNotification";

const StudioContext = createContext(null);
export const API = process.env.REACT_APP_API_URL || "/api";

export function StudioProvider({ children }) {
  const [player, setPlayer] = useState(null);
  const [worker, setWorker] = useState({ alive: false, activeWorker: null, recentWorkers: [] });
  const [latestRun, setLatestRun] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paywallOpen, setPaywallOpen] = useState(false);

  const fetchGameState = useCallback(async () => {
    try {
      const res = await fetch(`${API}/game/state`);
      if (res.ok) {
        const data = await res.json();
        if (data.player) setPlayer(data.player);
        if (data.worker) setWorker(data.worker);
        setLatestRun(data.latestRun || null);
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGameState();
    let es = null;
    let retryTimer = null;

    const connect = () => {
      es = new EventSource(`${API}/game/events`);
      es.addEventListener("game_state", (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.player) setPlayer(data.player);
          if (data.worker) setWorker(data.worker);
          if (data.latestRun !== undefined) setLatestRun(data.latestRun);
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
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      es?.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [fetchGameState]);

  const toggleOffline = useCallback(async () => {
    try {
      const res = await fetch(`${API}/game/offline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isOffline: !player?.is_offline }),
      });
      const data = await res.json();
      if (data.player) {
        setPlayer(data.player);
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
  }, [player?.is_offline]);

  const toggleSubscription = useCallback(async (forcePro = null) => {
    try {
      const nextTier = forcePro === true ? "pro" : forcePro === false ? "free" : player?.subscription_tier === "pro" ? "free" : "pro";
      const res = await fetch(`${API}/player/subscription`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: nextTier }),
      });
      const data = await res.json();
      if (data.player) {
        setPlayer(data.player);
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
  }, [player?.subscription_tier]);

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
        setPlayer(data.player);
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
  }, [player?.wifi_disconnected]);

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
        toast("success", "🔄 Worker Restarted!", `PID ${data.pid} recovering interrupted runs...`);
      }
      setTimeout(fetchGameState, 800);
    } catch (err) {
      toast("error", "Restart worker failed", err.message);
    }
  }, [fetchGameState]);

  const collectElixir = useCallback(async (collectorId = null) => {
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
      if (data.player) setPlayer(data.player);
      toast("success", `Collected +${data.harvested || 0} Elixir`, "Transferred to Elixir Storage");
    } catch (err) {
      toast("error", "Collection failed", err.message);
    }
  }, []);

  const setCollectorPreset = useCallback(async (preset) => {
    try {
      const res = await fetch(`${API}/game/collectors/preset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset }),
      });
      const data = await res.json();
      if (data.player) {
        setPlayer(data.player);
        toast("info", `Collectors set to ${preset.toUpperCase()}`, "Village state updated in PostgreSQL");
      }
    } catch (err) {
      toast("error", "Preset update failed", err.message);
    }
  }, []);

  return (
    <StudioContext.Provider
      value={{
        player,
        worker,
        latestRun,
        loading,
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
