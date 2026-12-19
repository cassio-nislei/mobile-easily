import Fastify from 'fastify';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mobileSyncRoutes } from '../../src/routes/mobileSyncRoutes.js';
import { env } from '../../src/config/env.js';

function makePayload(operationId = 'route-op-001') {
  return {
    schemaVersion: 1,
    deviceId: 'device-route',
    operations: [{
      operationId,
      entity: 'embarque',
      sourceCodigo: 1001,
      createdAt: '2026-09-30T12:00:00.000Z',
      payload: { peso: 10.25, unidade: 'kg' },
    }],
  };
}

describe('mobileSyncRoutes', () => {
  let app;
  let seen;
  let service;

  const inject = (options) => app.inject({
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(env.apiKey ? { 'x-api-key': env.apiKey } : {}),
    },
  });

  beforeEach(async () => {
    seen = new Map();
    service = {
      stageBatch: async (batch) => {
        const results = batch.operations.map((operation) => {
          const hash = JSON.stringify(operation.payload);
          const existing = seen.get(operation.operationId);
          if (existing && existing !== hash) {
            return { operationId: operation.operationId, status: 'conflict', code: 'PAYLOAD_CONFLICT' };
          }
          if (existing) {
            return { operationId: operation.operationId, status: 'already_processed', code: 'ALREADY_CONFIRMED_IN_FIREBIRD' };
          }
          seen.set(operation.operationId, hash);
          return { operationId: operation.operationId, status: 'accepted', code: 'FIREBIRD_COMMITTED' };
        });
        return {
          success: true,
          staged: true,
          firebirdConfirmed: results.filter((item) => ['accepted', 'already_processed'].includes(item.status)).length,
          accepted: results.filter((item) => item.status === 'accepted').length,
          alreadyProcessed: results.filter((item) => item.status === 'already_processed').length,
          pending: 0,
          rejected: 0,
          conflicts: results.filter((item) => item.status === 'conflict').length,
          results,
        };
      },
    };
    app = Fastify({ logger: false });
    await app.register(mobileSyncRoutes, { service });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('retorna resultados itemizados somente após confirmação Firebird', async () => {
    const response = await inject({
      method: 'POST',
      url: '/mobile-sync/events',
      payload: makePayload(),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      success: true,
      staged: true,
      firebirdConfirmed: 1,
      accepted: 1,
      alreadyProcessed: 0,
      conflicts: 0,
    });
    expect(response.json().results[0].status).toBe('accepted');
    expect(response.json().uploaded).toBeUndefined();
    expect(response.json().results).toHaveLength(1);
  });

  it('trata replay e conflito por operationId', async () => {
    const first = await inject({ method: 'POST', url: '/mobile-sync', payload: makePayload() });
    const replay = await inject({ method: 'POST', url: '/sync/mobile', payload: makePayload() });
    const conflictPayload = makePayload();
    conflictPayload.operations[0].payload.peso = 99;
    const conflict = await inject({ method: 'POST', url: '/sync/mobile', payload: conflictPayload });

    expect(first.json().results[0].status).toBe('accepted');
    expect(replay.json().results[0].status).toBe('already_processed');
    expect(conflict.json().results[0].status).toBe('conflict');
  });

  it('retorna 400 para versão inválida e lote acima do máximo', async () => {
    const invalidVersion = await inject({
      method: 'POST',
      url: '/sync/mobile',
      payload: { ...makePayload(), schemaVersion: 2 },
    });
    const tooManyOperations = Array.from({ length: 501 }, (_, index) => ({
      ...makePayload(`route-op-${index}`).operations[0],
    }));
    const tooLarge = await inject({
      method: 'POST',
      url: '/sync/mobile',
      payload: { ...makePayload(), operations: tooManyOperations },
    });

    expect(invalidVersion.statusCode).toBe(400);
    expect(invalidVersion.json().error.code).toBe('VALIDATION_ERROR');
    expect(tooLarge.statusCode).toBe(400);
  });
});
