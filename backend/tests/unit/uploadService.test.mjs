import { describe, it, expect, beforeEach, vi } from 'vitest';
import { uploadService } from '../../src/services/uploadService.js';
import { embarqueRepository } from '../../src/repositories/embarqueRepository.js';
import { auditService } from '../../src/services/auditService.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { sqliteManager } from '../../src/database/sqlite.js';

vi.mock('../../src/repositories/embarqueRepository.js');
vi.mock('../../src/services/auditService.js');
vi.mock('../../src/database/firebird.js');

describe('UploadService', () => {
  const mockEmbarques = [
    { numembarque: 1, dtembarque: '2026-01-15', codcliente: 100, placa_veiculo: 'ABC-1234', motorista: 'João', status: 'N' },
    { numembarque: 2, dtembarque: '2026-01-16', codcliente: 200, placa_veiculo: 'DEF-5678', motorista: 'Maria', status: 'N' },
  ];

  const mockCaixas = [
    { numembarque: 1, item: 1, codproduto: 1000, quantidade: 10, peso_liquido: 100 },
    { numembarque: 1, item: 2, codproduto: 1001, quantidade: 5, peso_liquido: 50 },
    { numembarque: 2, item: 1, codproduto: 1002, quantidade: 3, peso_liquido: 30 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    embarqueRepository.getEmbarquesPendentes.mockReturnValue(mockEmbarques);
    embarqueRepository.getCaixasPendentes.mockReturnValue(mockCaixas);
    embarqueRepository.updateEmbarquesStatusSincronizado.mockReturnValue({ changes: 2 });
    embarqueRepository.updateCaixasStatusSincronizado.mockReturnValue({ changes: 3 });

    // Mock Firebird connection
    const mockDb = {
      query: vi.fn().mockImplementation((sql, params, cb) => cb(null, [])),
      detach: vi.fn(),
    };

    const mockTransaction = {
      commit: vi.fn().mockImplementation(cb => cb(null)),
      rollback: vi.fn().mockImplementation(cb => cb(null)),
    };

    firebirdPool.getConnection.mockResolvedValue(mockDb);
    firebirdPool.beginTransaction.mockResolvedValue(mockTransaction);
    firebirdPool.commit.mockResolvedValue(undefined);
    firebirdPool.rollback.mockResolvedValue(undefined);
    firebirdPool.queryInTransaction.mockResolvedValue([]);

    auditService.logStart.mockReturnValue({ syncId: 'test-sync-id', inicio: new Date().toISOString() });
    auditService.logSuccess.mockImplementation(() => {});
    auditService.logError.mockImplementation(() => {});
  });

  it('deve enviar embarques e caixas com sucesso', async () => {
    const result = await uploadService.uploadData();

    expect(result.success).toBe(true);
    expect(result.embarques).toBe(2);
    expect(result.caixas).toBe(3);
    expect(result.totalRegistros).toBe(5);

    // Verifica transação Firebird
    expect(firebirdPool.getConnection).toHaveBeenCalled();
    expect(firebirdPool.beginTransaction).toHaveBeenCalled();
    expect(firebirdPool.commit).toHaveBeenCalled();
    expect(firebirdPool.rollback).not.toHaveBeenCalled();

    // Verifica atualização status local
    expect(embarqueRepository.updateEmbarquesStatusSincronizado).toHaveBeenCalledWith([1, 2]);
    expect(embarqueRepository.updateCaixasStatusSincronizado).toHaveBeenCalledWith(mockCaixas);
  });

  it('não deve enviar se não há embarques nem caixas pendentes', async () => {
    embarqueRepository.getEmbarquesPendentes.mockReturnValue([]);
    embarqueRepository.getCaixasPendentes.mockReturnValue([]);

    const result = await uploadService.uploadData();

    expect(result.success).toBe(true);
    expect(result.embarques).toBe(0);
    expect(result.caixas).toBe(0);
    expect(firebirdPool.getConnection).not.toHaveBeenCalled();
  });

  it('deve enviar caixas pendentes mesmo sem embarque pai pendente', async () => {
    const orphanCaixa = { ...mockCaixas[0], numembarque: 999 };
    embarqueRepository.getEmbarquesPendentes.mockReturnValue([]);
    embarqueRepository.getCaixasPendentes.mockReturnValue([orphanCaixa]);

    const result = await uploadService.uploadData();

    expect(result.success).toBe(true);
    expect(result.embarques).toBe(0);
    expect(result.caixas).toBe(1);
    expect(result.totalRegistros).toBe(1);
    expect(embarqueRepository.getCaixasPendentes).toHaveBeenCalledWith([]);
    expect(embarqueRepository.insertCaixaFirebird).toHaveBeenCalledWith(
      expect.anything(),
      orphanCaixa
    );
    expect(embarqueRepository.updateCaixasStatusSincronizado).toHaveBeenCalledWith([orphanCaixa]);
  });

  it('deve fazer rollback e não alterar status local se Firebird falhar', async () => {
    firebirdPool.commit.mockRejectedValue(new Error('Firebird deadlock'));

    await expect(uploadService.uploadData()).rejects.toThrow('Firebird deadlock');

    expect(firebirdPool.rollback).toHaveBeenCalled();
    expect(embarqueRepository.updateEmbarquesStatusSincronizado).not.toHaveBeenCalled();
    expect(embarqueRepository.updateCaixasStatusSincronizado).not.toHaveBeenCalled();
    expect(auditService.logError).toHaveBeenCalled();
  });

  it('deve liberar conexão Firebird mesmo em caso de erro', async () => {
    const mockDb = { detach: vi.fn(), query: vi.fn().mockImplementation((sql, params, cb) => cb(null, [])) };
    firebirdPool.getConnection.mockResolvedValue(mockDb);
    firebirdPool.commit.mockRejectedValue(new Error('Commit failed'));

    try {
      await uploadService.uploadData();
    } catch {}

    expect(mockDb.detach).toHaveBeenCalled();
  });
});