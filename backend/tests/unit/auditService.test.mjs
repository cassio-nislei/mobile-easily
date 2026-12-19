import { describe, it, expect, beforeEach, vi } from 'vitest';
import { auditService } from '../../src/services/auditService.js';
import { sqliteManager } from '../../src/database/sqlite.js';

describe('AuditService', () => {
  beforeEach(() => {
    sqliteManager.exec('DELETE FROM sync_audit');
  });

  it('deve registrar início de sync', () => {
    const { syncId, inicio } = auditService.logStart('DOWNLOAD', 'test-user');

    expect(syncId).toBeDefined();
    expect(inicio).toBeDefined();
    expect(typeof syncId).toBe('string');

    const row = sqliteManager.get('SELECT * FROM sync_audit WHERE sync_id = ?', [syncId]);
    expect(row).toBeDefined();
    expect(row.tipo).toBe('DOWNLOAD');
    expect(row.usuario).toBe('test-user');
    expect(row.erro).toBeNull();
  });

  it('deve registrar sucesso com contagem', () => {
    const { syncId } = auditService.logStart('UPLOAD');
    auditService.logSuccess(syncId, 42);

    const row = sqliteManager.get('SELECT * FROM sync_audit WHERE sync_id = ?', [syncId]);
    expect(row.qtd_registros).toBe(42);
    expect(row.fim).toBeDefined();
    expect(row.erro).toBeNull();
  });

  it('deve registrar erro', () => {
    const { syncId } = auditService.logStart('DOWNLOAD');
    auditService.logError(syncId, new Error('Connection timeout'));

    const row = sqliteManager.get('SELECT * FROM sync_audit WHERE sync_id = ?', [syncId]);
    expect(row.erro).toBe('Connection timeout');
    expect(row.fim).toBeDefined();
  });

  it('deve retornar histórico paginado', () => {
    // Insere alguns registros
    for (let i = 0; i < 5; i++) {
      const { syncId } = auditService.logStart(i % 2 === 0 ? 'DOWNLOAD' : 'UPLOAD');
      auditService.logSuccess(syncId, i * 10);
    }

    const history = auditService.getHistory(3, 0);
    expect(history.length).toBe(3);
    expect(history[0].tipo).toBe('DOWNLOAD'); // Mais recente primeiro
  });

  it('deve retornar estatísticas', () => {
    const primeiro = auditService.logStart('DOWNLOAD');
    auditService.logSuccess(primeiro.syncId, 10);
    const segundo = auditService.logStart('UPLOAD');
    auditService.logSuccess(segundo.syncId, 5);
    const terceiro = auditService.logStart('DOWNLOAD');
    auditService.logError(terceiro.syncId, new Error('Fail'));

    const stats = auditService.getStats();

    expect(stats.total).toBe(3);
    expect(stats.downloads).toBe(2);
    expect(stats.uploads).toBe(1);
    expect(stats.erros).toBe(1);
    expect(stats.ultimos.length).toBe(3);
  });
});