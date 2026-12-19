// @fn
// MIGRATION 007: Estado de confirmação Firebird do outbox mobile
//
// A coluna status da migration 006 significava apenas staging. Registros
// antigos são deliberadamente rebaixados para pending_firebird: staging não é
// confirmação do ERP.
//
// O SQLite não tem "ADD COLUMN IF NOT EXISTS", então essa migration verifica
// cada coluna antes de adicioná-la, permitindo reaplicação segura em bancos
// já existentes.
export default function migrate007(db) {
  const addColumnIfMissing = (table, column, type) => {
    const exists = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .some((c) => c.name === column);

    if (exists) {
      return;
    }

    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };

  addColumnIfMissing('mobile_sync_events', 'firebird_table', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_codigo', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_resolution', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_confirmed_at', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_error_code', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_error', 'TEXT');
  addColumnIfMissing('mobile_sync_events', 'firebird_attempt_count', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('mobile_sync_events', 'firebird_last_attempt_at', 'TEXT');

  // Rebaixar registros antigos de 'accepted' para 'pending_firebird'
  db.exec(`
    UPDATE mobile_sync_events
    SET status = 'pending_firebird'
    WHERE status = 'accepted';
  `);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_mobile_sync_events_firebird_status
      ON mobile_sync_events(status, firebird_last_attempt_at);
  `);

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_mobile_sync_events_firebird_natural_key
      ON mobile_sync_events(firebird_table, firebird_resolution, firebird_codigo);
  `);
}
