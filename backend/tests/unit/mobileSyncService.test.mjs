import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  MobileSyncService,
  canonicalizePayload,
  hashPayload,
} from '../../src/services/mobileSyncService.js';
import { mobileSyncRepository } from '../../src/repositories/mobileSyncRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';

const fakeFirebirdRepository = {
  persist: vi.fn(async () => ({
    status: 'accepted',
    code: 'FIREBIRD_COMMITTED',
    resolution: 'firebird_committed',
    firebirdCodigo: 9001,
  })),
};
const service = new MobileSyncService(mobileSyncRepository, fakeFirebirdRepository);

function makeBatch(payload = { peso: 12.5, produto: { codigo: 7, descricao: 'Corte' } }) {
  return {
    schemaVersion: 1,
    deviceId: 'device-001',
    operations: [{
      operationId: 'op-001',
      entity: 'embarque',
      sourceCodigo: 'ERP-7',
      createdAt: '2026-09-30T12:00:00.000Z',
      payload,
    }],
  };
}

describe('MobileSyncService', () => {
  beforeEach(() => {
    sqliteManager.exec('DELETE FROM mobile_sync_events');
    fakeFirebirdRepository.persist.mockClear();
  });

  it('calcula hash SHA-256 de payload com chaves ordenadas', () => {
    expect(canonicalizePayload({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
    expect(hashPayload({ b: 2, a: 1 })).toBe(hashPayload({ a: 1, b: 2 }));
  });

  it('confirma uma operação no Firebird e trata replay equivalente como já processado', async () => {
    const first = await service.stageBatch(makeBatch({ b: 2, a: 1 }));
    const replay = await service.stageBatch(makeBatch({ a: 1, b: 2 }));

    expect(first.accepted).toBe(1);
    expect(first.results[0].status).toBe('accepted');
    expect(replay.accepted).toBe(0);
    expect(replay.alreadyProcessed).toBe(1);
    expect(replay.results[0].status).toBe('already_processed');
    expect(fakeFirebirdRepository.persist).toHaveBeenCalledTimes(1);
    expect(sqliteManager.get('SELECT status FROM mobile_sync_events').status).toBe('firebird_committed');
  });

  it('retorna conflito para o mesmo operationId com payload diferente', async () => {
    await service.stageBatch(makeBatch({ peso: 12.5 }));
    const result = await service.stageBatch(makeBatch({ peso: 13.5 }));

    expect(result.conflicts).toBe(1);
    expect(result.results[0].status).toBe('conflict');
    expect(result.results[0].code).toBe('PAYLOAD_CONFLICT');
    expect(sqliteManager.get('SELECT COUNT(*) AS count FROM mobile_sync_events').count).toBe(1);
  });

  it('rejeita versão e lote fora do contrato', async () => {
    await expect(service.stageBatch({
      ...makeBatch(),
      schemaVersion: 2,
    })).rejects.toThrow();

    await expect(service.stageBatch({
      ...makeBatch(),
      operations: [],
    })).rejects.toThrow();
  });
});
