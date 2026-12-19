import { createHash } from 'crypto';
import { Mutex } from 'async-mutex';
import { mobileSyncBatchSchema } from '../middleware/validation.js';
import { mobileSyncRepository } from '../repositories/mobileSyncRepository.js';
import { mobileFirebirdRepository, MobileFirebirdError } from '../repositories/mobileFirebirdRepository.js';
import { sqliteManager } from '../database/sqlite.js';
import {
  MobileSyncValidationError,
  getFirebirdTable,
} from './mobileSyncConverter.js';

function canonicalizeJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Payload contém número não finito');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalizeJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  throw new TypeError('Payload contém valor que não pode ser canonicalizado');
}

export function canonicalizePayload(payload) {
  return canonicalizeJson(payload);
}

export function hashPayload(payload) {
  return createHash('sha256')
    .update(canonicalizePayload(payload), 'utf8')
    .digest('hex');
}

function baseResult(event, record) {
  return {
    operationId: event.operationId,
    payloadHash: record.payload_hash,
    eventId: record.id,
    stagedAt: record.staged_at,
    firebirdTable: record.firebird_table ?? undefined,
    firebirdCodigo: record.firebird_codigo ?? undefined,
  };
}

function resultFromStoredState(event, record) {
  const base = baseResult(event, record);
  if (record.status === 'firebird_committed') {
    return {
      ...base,
      status: 'already_processed',
      code: 'ALREADY_CONFIRMED_IN_FIREBIRD',
      result: record.firebird_resolution ?? 'firebird_committed',
    };
  }
  if (record.status === 'conflict') {
    return {
      ...base,
      status: 'conflict',
      code: record.firebird_error_code ?? 'GTIN_CONFLICT',
      message: record.firebird_error ?? 'Operação mantida em conflito para revisão',
    };
  }
  if (record.status === 'rejected') {
    return {
      ...base,
      status: 'rejected',
      code: record.firebird_error_code ?? 'INVALID_MOBILE_SNAPSHOT',
      message: record.firebird_error ?? 'Operação rejeitada por validação',
    };
  }
  return null;
}

function removerPedidoLocalConfirmado(entity, payload) {
  if (entity !== 'embarque') return;
  const valor = payload?.CODPEDIDO ?? payload?.ROMANEIO;
  const codigoPedido = Number(String(valor ?? '').trim());
  if (!Number.isFinite(codigoPedido)) return;

  sqliteManager.transaction(() => {
    sqliteManager.run('DELETE FROM c000057 WHERE numpedido = ?', [codigoPedido]);
    sqliteManager.run('DELETE FROM c000056 WHERE numpedido = ?', [codigoPedido]);
  })();
}

/**
 * Orquestra staging SQLite e confirmação durável nas tabelas Firebird ERP.
 * `accepted` só é emitido depois do callback de COMMIT bem-sucedido.
 */
export class MobileSyncService {
  constructor(
    repository = mobileSyncRepository,
    firebirdRepository = mobileFirebirdRepository,
    mutex = new Mutex(),
  ) {
    this.repository = repository;
    this.firebirdRepository = firebirdRepository;
    this.mutex = mutex;
  }

  async processEvent(event, record) {
    const stored = resultFromStoredState(event, record);
    if (stored) {
      if (stored.status === 'already_processed') {
        removerPedidoLocalConfirmado(event.entity, event.payload);
      }
      return stored;
    }

    let table;
    try {
      table = getFirebirdTable(event.entity);
      this.repository.markProcessing(event.operationId, table);
      const persisted = await this.firebirdRepository.persist(event.entity, event.payload);
      if (persisted.status === 'conflict') {
        this.repository.markConflict(event.operationId, {
          code: persisted.code,
          message: persisted.message,
        });
      } else {
        this.repository.markFirebirdCommitted(event.operationId, {
          table,
          firebirdCodigo: persisted.firebirdCodigo,
          resolution: persisted.resolution,
        });
        removerPedidoLocalConfirmado(event.entity, event.payload);
      }
      const updated = this.repository.findByOperationId(event.operationId) ?? record;
      return {
        ...baseResult(event, updated),
        status: persisted.status,
        code: persisted.code,
        result: persisted.resolution,
        firebirdTable: table,
        firebirdCodigo: persisted.firebirdCodigo ?? undefined,
        message: persisted.message,
      };
    } catch (error) {
      const base = baseResult(event, record);
      if (error instanceof MobileSyncValidationError) {
        this.repository.markRejected(event.operationId, {
          code: error.code,
          message: error.message,
        });
        return {
          ...base,
          status: 'rejected',
          code: error.code,
          message: error.message,
          firebirdTable: table,
        };
      }
      if (error instanceof MobileFirebirdError) {
        this.repository.markIndeterminate(event.operationId, {
          code: error.code,
          message: error.message,
        });
        return {
          ...base,
          status: 'indeterminate',
          code: error.code,
          message: error.message,
          firebirdTable: table,
        };
      }

      this.repository.markIndeterminate(event.operationId, {
        code: 'FIREBIRD_SYNC_INDETERMINATE',
        message: 'Falha inesperada ao confirmar no Firebird',
      });
      return {
        ...base,
        status: 'indeterminate',
        code: 'FIREBIRD_SYNC_INDETERMINATE',
        message: 'Falha inesperada ao confirmar no Firebird',
        firebirdTable: table,
      };
    }
  }

  async stageBatch(batch) {
    const parsedBatch = mobileSyncBatchSchema.parse(batch);
    const events = parsedBatch.operations.map((operation) => {
      const payloadJson = canonicalizePayload(operation.payload);
      return {
        ...operation,
        deviceId: parsedBatch.deviceId,
        payloadJson,
        payloadHash: createHash('sha256').update(payloadJson, 'utf8').digest('hex'),
      };
    });

    const stagedEvents = this.repository.stageBatch(events);
    const results = [];
    for (const [index, { inserted, record }] of stagedEvents.entries()) {
      const event = events[index];
      if (record.payload_hash !== event.payloadHash) {
        this.repository.markConflict(event.operationId, {
          code: 'PAYLOAD_CONFLICT',
          message: 'operationId já foi recebido com payload diferente',
        });
        results.push({
          operationId: event.operationId,
          status: 'conflict',
          code: 'PAYLOAD_CONFLICT',
          message: 'operationId já foi recebido com payload diferente',
          payloadHash: event.payloadHash,
          existingPayloadHash: record.payload_hash,
          eventId: record.id,
        });
        continue;
      }

      const stored = resultFromStoredState(event, record);
      if (stored) {
        results.push(stored);
        continue;
      }

      // Serializa a escrita Firebird dentro deste processo. A base real não
      // possui índice único em GTINFRIGO; múltiplos servidores ainda exigem
      // índice exclusivo ou lock distribuído para eliminar a corrida global.
      const result = await this.mutex.runExclusive(() => this.processEvent(event, record));
      results.push({ ...result, inserted: inserted && result.status === 'accepted' });
    }

    const accepted = results.filter((result) => result.status === 'accepted').length;
    const alreadyProcessed = results.filter((result) => result.status === 'already_processed').length;
    const pending = results.filter((result) => ['pending_firebird', 'processing', 'indeterminate'].includes(result.status)).length;
    const rejected = results.filter((result) => result.status === 'rejected').length;
    const conflicts = results.filter((result) => result.status === 'conflict').length;

    return {
      success: true,
      schemaVersion: parsedBatch.schemaVersion,
      deviceId: parsedBatch.deviceId,
      staged: true,
      firebirdConfirmed: accepted + alreadyProcessed,
      accepted,
      alreadyProcessed,
      pending,
      rejected,
      conflicts,
      results,
      message: 'Operações confirmadas individualmente no Firebird ou mantidas pendentes para retry',
    };
  }
}

export const mobileSyncService = new MobileSyncService();
export default mobileSyncService;
