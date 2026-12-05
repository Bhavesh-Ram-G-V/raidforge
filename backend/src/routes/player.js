import { Router } from "express";
import { query } from "../db/index.js";
import { notifyGameStateChanged } from "../engine/eventBus.js";

const router = Router();

router.get("/profile", async (req, res) => {
  try {
    const r = await query("SELECT * FROM player_state WHERE id = 'default_player'");
    res.json({ player: r.rows[0] || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/subscription", async (req, res) => {
  try {
    const { tier, active } = req.body || {};
    const cur = await query("SELECT subscription_tier, subscription_active FROM player_state WHERE id = 'default_player'");
    const currentTier = cur.rows[0]?.subscription_tier || "free";

    const nextTier =
      tier === "pro" || tier === "free"
        ? tier
        : typeof active === "boolean"
        ? active
          ? "pro"
          : "free"
        : currentTier === "pro"
        ? "free"
        : "pro";

    const isPro = nextTier === "pro";

    const updated = await query(
      `UPDATE player_state
       SET subscription_tier = $1, subscription_active = $2, updated_at = now()
       WHERE id = 'default_player'
       RETURNING *`,
      [nextTier, isPro]
    );
    await notifyGameStateChanged(updated.rows[0], isPro ? "subscription_pro" : "subscription_free");
    res.json({ player: updated.rows[0], subscriptionTier: nextTier, subscriptionActive: isPro });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
