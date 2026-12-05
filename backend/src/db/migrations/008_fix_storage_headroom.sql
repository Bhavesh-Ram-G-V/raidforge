-- 008_fix_storage_headroom.sql
-- Ensure default_player has Elixir storage headroom so auto-harvest transfers real Elixir.

UPDATE player_state
SET elixir_storage_cap = 7000,
    elixir = CASE WHEN elixir >= 6000 THEN 1200 ELSE elixir END,
    updated_at = now()
WHERE id = 'default_player';
