import { sqliteManager } from '../database/sqlite.js';

const tableName = 'mobile_sync_events';

function isOperationIdConflict(error) {
  return error?.code === 'SQLITE_CONSTRAINT_UNIQUE' &&
    error?.message?.includes(`${tableName}.operation_id`);
}

/** Repository do staging durável e do estado de confirmação Firebird. */
export class MobileSyncRepository {
  constructor(db = sqliteManager) {
    this.db = db;
  }

  findByOperationId(operationId) {
    return this.db.get(
      `SELECT * FROM ${tableName} WHERE operation_id = ?`,
      [operationId],
    );
  }

  insert(event) {
    return this.db.run(
      `INSERT INTO ${tableName} (
        operation_id, device_id, entity, source_codigo, created_at,
        payload_json, payload_hash, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_firebird')`,
      [
        event.operationId,
        event.deviceId,
        event.entity,
        event.sourceCodigo,
        event.createdAt,
        event.payloadJson,
        event.payloadHash,
      ],
    );
  }

  stageBatch(events) {
    if (!events.length) return [];

    return this.db.transaction(() => events.map((event) => {
      let existing = this.findByOperationId(event.operationId);
      if (existing) return { inserted: false, record: existing };

      let inserted = false;
      try {
        this.insert(event);
        inserted = true;
      } catch (error) {
        // A UNIQUE key protects against another request winning the race.
        if (!isOperationIdConflict(error)) throw error;
      }

      existing = this.findByOperationId(event.operationId);
      if (!existing) {
        throw new Error(`Evento mobile não encontrado após inserção: ${event.operationId}`);
      }
      return { inserted, record: existing };
    }))();
  }

  markProcessing(operationId, table) {
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE ${tableName}
       SET status = 'processing', firebird_table = ?, firebird_attempt_count = firebird_attempt_count + 1,
           firebird_last_attempt_at = ?, firebird_error_code = NULL, firebird_error = NULL
       WHERE operation_id = ?`,
      [table, now, operationId],
    );
  }

  markFirebirdCommitted(operationId, details) {
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE ${tableName}
       SET status = 'firebird_committed', firebird_table = ?, firebird_codigo = ?,
           firebird_resolution = ?, firebird_confirmed_at = ?,
           firebird_error_code = NULL, firebird_error = NULL
       WHERE operation_id = ?`,
      [details.table, details.firebirdCodigo == null ? null : String(details.firebirdCodigo), details.resolution, now, operationId],
    );
  }

  markIndeterminate(operationId, details = {}) {
    this.db.run(
      `UPDATE ${tableName}
       SET status = 'indeterminate', firebird_error_code = ?, firebird_error = ?
       WHERE operation_id = ?`,
      [details.code ?? 'FIREBIRD_SYNC_INDETERMINATE', details.message ?? null, operationId],
    );
  }

  markRejected(operationId, details = {}) {
    this.db.run(
      `UPDATE ${tableName}
       SET status = 'rejected', firebird_error_code = ?, firebird_error = ?
       WHERE operation_id = ?`,
      [details.code ?? 'INVALID_MOBILE_SNAPSHOT', details.message ?? null, operationId],
    );
  }

  markConflict(operationId, details = {}) {
    this.db.run(
      `UPDATE ${tableName}
       SET status = 'conflict', firebird_resolution = 'conflict',
           firebird_error_code = ?, firebird_error = ?
       WHERE operation_id = ?`,
      [details.code ?? 'GTIN_CONFLICT', details.message ?? null, operationId],
    );
  }
}

export const mobileSyncRepository = new MobileSyncRepository();
export default mobileSyncRepository;
