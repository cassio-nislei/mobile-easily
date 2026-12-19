-- ===========================================
-- MIGRATION 006: Mobile sync staging events
-- ===========================================
-- Stores mobile operations durably before any future Firebird processing.
-- An operation ID is idempotent and its payload hash detects re-use conflicts.

CREATE TABLE IF NOT EXISTS mobile_sync_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id TEXT NOT NULL UNIQUE,
  device_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  source_codigo TEXT,
  created_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'accepted',
  staged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mobile_sync_events_device
  ON mobile_sync_events(device_id);

CREATE INDEX IF NOT EXISTS idx_mobile_sync_events_status
  ON mobile_sync_events(status);

CREATE INDEX IF NOT EXISTS idx_mobile_sync_events_created_at
  ON mobile_sync_events(created_at);
