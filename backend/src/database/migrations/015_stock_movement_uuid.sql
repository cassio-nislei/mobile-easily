-- ===========================================
-- MIGRATION 015: Stock movement UUID for idempotency
-- ===========================================

CREATE TABLE IF NOT EXISTS stock_movement_processed (
  movement_hash TEXT PRIMARY KEY
);