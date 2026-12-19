import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { desossaMiudosUploadService } from '../../src/services/desossaMiudosUploadService.js';
import { desossaMiudosRepository } from '../../src/repositories/desossaMiudosRepository.js';
import { estoqueRepository } from '../../src/repositories/estoqueRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { auditService } from '../../src/services/auditService.js';
import metrics from '../../src/middleware/metrics.js';

// Mock do Firebird Pool
const mockDb = {
  execute: vi.fn().mockResolvedValue(undefined),
  detach: vi.fn(),
};

const mockTransaction = {};

vi.mock('../../src/database/firebird.js', () => ({
  firebirdPool: {
    getConnection: vi.fn().mockResolvedValue(mockDb),
    beginTransaction: vi.fn().mockResolvedValue(mockTransaction),
    commit: vi.fn().mockResolvedValue(undefined),
    rollback: vi.fn().mockResolvedValue(undefined),
    testConnection: vi.fn().mockResolvedValue(true),
    queryInTransaction: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../src/services/auditService.js', () => ({
  auditService: {
    logStart: vi.fn().mockReturnValue({ syncId: 'test-sync-id', inicio: new Date().toISOString() }),
    logSuccess: vi.fn(),
    logError: vi.fn(),
  },
}));

vi.mock('../../src/middleware/metrics.js', () => ({
  default: {
    updateDesossaPending: vi.fn(),
    updateMiudosPending: vi.fn(),
    recordSyncMetrics: vi.fn(),
  },
}));

describe('Stock Movement Integration Test - Desossa/Miudos Upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Limpar tabela de movimentos processados
    sqliteManager.exec(`DELETE FROM stock_movement_processed`);

    // Limpar tabelas de desossa/miudos
    sqliteManager.exec(`DELETE FROM desossa`);
    sqliteManager.exec(`DELETE FROM miudos`);

    // Reset sequence
    sqliteManager.exec(`UPDATE c000000 SET sequencia = 1 WHERE codigo = 'c000032'`);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('deve movimentar estoque (ENTRADA) ao fazer upload de desossa/miudos', async () => {
    // Arrange: Inserir desossa e miudos com STATUS = 'N' (pendentes de upload)
    const desossaData = {
      CODIGO: 1001,
      DATAATUAL: '2026-01-15',
      DATAEMISSAO: '2026-01-15',
      CODIGOPRODUTO: '001001',
      TURNO: 1,
      QTDEPC: 10,
      QTDEKG: 500.500,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: '10:00:00',
      GTINFRIGO: '7891234567890',
      USUARIO: 'OPERADOR1',
      STATUS: 'N', // Pendente
      TIPO: 1,
      COD_PRODUTO: 1001,
      MARCA: '1',
      LOTE: 'L001',
      ESTOQUE: 1,
      DATAALTEROU: '2026-01-15',
      HORAALTEROU: '10:00:00',
      QTDEKG_ANT: 0,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 25.50,
      UNIDNEG: '000001',
    };

    const miudosData = {
      CODIGO: 2001,
      DATAATUAL: '2026-01-15',
      DATAEMISSAO: '2026-01-15',
      CODIGOPRODUTO: '001002',
      TURNO: 1,
      QTDEPC: 5,
      QTDEKG: 100.250,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: '10:30:00',
      GTINFRIGO: '7891234567891',
      USUARIO: 'OPERADOR1',
      STATUS: 'N', // Pendente
      TIPO: 1,
      COD_PRODUTO: 1002,
      MARCA: '1',
      LOTE: 'L002',
      ESTOQUE: 1,
      DATAALTEROU: '2026-01-15',
      HORAALTEROU: '10:30:00',
      QTDEKG_ANT: 0,
      CODCONTRATO: 10,
      UNITARIO: 0,
      VALOR: 15.75,
      CONCILIADO: 0,
      UNIDNEG: '000001',
    };

    desossaMiudosRepository.insertDesossaLocal(desossaData);
    desossaMiudosRepository.insertMiudosLocal(miudosData);

    // Verificar que estão pendentes
    const pendentesDesossa = desossaMiudosRepository.getDesossaPendentes();
    const pendentesMiudos = desossaMiudosRepository.getMiudosPendentes();

    expect(pendentesDesossa.length).toBe(1);
    expect(pendentesMiudos.length).toBe(1);

    // Act: Executar upload
    const result = await desossaMiudosUploadService.uploadDesossaMiudos();

    // Assert: Verificar resultado do upload
    expect(result.success).toBe(true);
    expect(result.desossa).toBe(1);
    expect(result.miudos).toBe(1);
    expect(result.totalRegistros).toBe(2);

    // Verificar que o Firebird recebeu os inserts
    expect(firebirdPool.getConnection).toHaveBeenCalled();
    expect(firebirdPool.beginTransaction).toHaveBeenCalled();
    expect(firebirdPool.commit).toHaveBeenCalled();

    // Verificar que desossa e miudos foram inseridos no Firebird
    expect(firebirdPool.queryInTransaction).toHaveBeenCalledTimes(2); // 1 desossa + 1 miudos

    // Verificar que status foi atualizado para 'S'
    const desossaAposSync = desossaMiudosRepository.getDesossaByCodigo(1001);
    const miudosAposSync = desossaMiudosRepository.getMiudosByCodigo(2001);
    expect(desossaAposSync.STATUS).toBe('S');
    expect(miudosAposSync.STATUS).toBe('S');

    // Verificar que movimento de estoque foi executado (INSERT INTO c000032)
    // Deve ter sido chamado 2 vezes (1 para desossa + 1 para miudos = 2 produtos diferentes)
    expect(mockDb.execute).toHaveBeenCalledTimes(2);

    // Verificar parâmetros da primeira chamada (desossa - produto 1001)
    const firstCall = mockDb.execute.mock.calls[0];
    expect(firstCall[0]).toContain('INSERT INTO c000032');
    expect(firstCall[1]).toEqual(expect.arrayContaining([
      expect.stringMatching(/^\d{6}$/), // sequencia
      'E', // tipo = entrada
      '1001', // codproduto
      25.50, // vl_usados
      expect.any(Number), // vl_totais
      500.500, // qtdekg (positivo = entrada)
      10, // qtdepc (positivo = entrada)
      '000001', // unidneg entrada
    ]));

    // Verificar parâmetros da segunda chamada (miudos - produto 1002)
    const secondCall = mockDb.execute.mock.calls[1];
    expect(secondCall[0]).toContain('INSERT INTO c000032');
    expect(secondCall[1]).toEqual(expect.arrayContaining([
      expect.stringMatching(/^\d{6}$/), // sequencia
      'E', // tipo = entrada
      '1002', // codproduto
      15.75, // vl_usados
      expect.any(Number), // vl_totais
      100.250, // qtdekg (positivo = entrada)
      5, // qtdepc (positivo = entrada)
      '000001', // unidneg entrada
    ]));

    // Verificar idempotência: rodar novamente não deve duplicar movimento
    mockDb.execute.mockClear();

    // Reinserir com STATUS = 'N'
    desossaMiudosRepository.insertDesossaLocal(desossaData);
    desossaMiudosRepository.insertMiudosLocal(miudosData);

    const result2 = await desossaMiudosUploadService.uploadDesossaMiudos();
    expect(result2.success).toBe(true);

    // Não deve ter executado novo movimento de estoque (idempotência)
    expect(mockDb.execute).not.toHaveBeenCalled();
  });

  it('deve consolidar movimentos do mesmo produto', async () => {
    // Arrange: Duas desossas do mesmo produto
    const desossa1 = {
      CODIGO: 3001,
      DATAATUAL: '2026-01-15',
      DATAEMISSAO: '2026-01-15',
      CODIGOPRODUTO: '001003',
      TURNO: 1,
      QTDEPC: 10,
      QTDEKG: 200.000,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: '10:00:00',
      GTINFRIGO: '7891234567892',
      USUARIO: 'OPERADOR1',
      STATUS: 'N',
      TIPO: 1,
      COD_PRODUTO: 1003,
      MARCA: '1',
      LOTE: 'L001',
      ESTOQUE: 1,
      DATAALTEROU: '2026-01-15',
      HORAALTEROU: '10:00:00',
      QTDEKG_ANT: 0,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 20.00,
      UNIDNEG: '000001',
    };

    const desossa2 = {
      CODIGO: 3002,
      DATAATUAL: '2026-01-15',
      DATAEMISSAO: '2026-01-15',
      CODIGOPRODUTO: '001003',
      TURNO: 1,
      QTDEPC: 5,
      QTDEKG: 100.000,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: '11:00:00',
      GTINFRIGO: '7891234567893',
      USUARIO: 'OPERADOR1',
      STATUS: 'N',
      TIPO: 1,
      COD_PRODUTO: 1003,
      MARCA: '1',
      LOTE: 'L002',
      ESTOQUE: 1,
      DATAALTEROU: '2026-01-15',
      HORAALTEROU: '11:00:00',
      QTDEKG_ANT: 0,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 20.00,
      UNIDNEG: '000001',
    };

    desossaMiudosRepository.insertDesossaLocal(desossa1);
    desossaMiudosRepository.insertDesossaLocal(desossa2);

    // Act
    const result = await desossaMiudosUploadService.uploadDesossaMiudos();

    // Assert
    expect(result.success).toBe(true);
    expect(result.desossa).toBe(2);

    // Deve ter consolidado: 200 + 100 = 300 KG, 10 + 5 = 15 PC
    // Apenas 1 INSERT na c000032 para o produto 1003
    expect(mockDb.execute).toHaveBeenCalledTimes(1);

    const call = mockDb.execute.mock.calls[0];
    expect(call[1]).toEqual(expect.arrayContaining([
      'E', // tipo entrada
      '1003', // codproduto
      20.00, // vl_usados
      6000, // vl_totais = 300 * 20
      300.000, // qtdekg consolidado
      15, // qtdepc consolidado
      '000001',
    ]));
  });

  it('não deve movimentar estoque se não há desossa/miudos pendentes', async () => {
    // Act: Upload sem dados pendentes
    const result = await desossaMiudosUploadService.uploadDesossaMiudos();

    // Assert
    expect(result.success).toBe(true);
    expect(result.desossa).toBe(0);
    expect(result.miudos).toBe(0);
    expect(result.message).toBe('Nenhum dado pendente para sincronizar');

    // Não deve ter chamado Firebird para movimento de estoque
    expect(mockDb.execute).not.toHaveBeenCalled();
  });
});