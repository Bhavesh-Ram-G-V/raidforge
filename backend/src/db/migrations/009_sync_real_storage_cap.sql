-- 009_sync_real_storage_cap.sql
-- Match TH2+ real village storage capacity (11,500) so auto-harvest works up to real game cap.

UPDATE player_state
SET elixir_storage_cap = GREATEST(elixir_storage_cap, 11500),
    updated_at = now()
WHERE id = 'default_player';
