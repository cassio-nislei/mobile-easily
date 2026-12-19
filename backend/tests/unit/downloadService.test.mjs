import { describe, it, expect, beforeEach, vi } from 'vitest';
import { downloadService } from '../../src/services/downloadService.js';
import { pedidoRepository } from '../../src/repositories/pedidoRepository.js';
import { clienteRepository } from '../../src/repositories/clienteRepository.js';
import { produtoRepository } from '../../src/repositories/produtoRepository.js';
import { estoqueRepository } from '../../src/repositories/estoqueRepository.js';
import { auditService } from '../../src/services/auditService.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdMock } from '../mocks/firebirdMock.js';

// Mock dos repositórios
vi.mock('../../src/repositories/pedidoRepository.js');
vi.mock('../../src/repositories/clienteRepository.js');
vi.mock('../../src/repositories/produtoRepository.js');
vi.mock('../../src/repositories/estoqueRepository.js');
vi.mock('../../src/services/auditService.js');
vi.mock('../../src/database/firebird.js', () => ({
  firebirdPool: firebirdMock,
}));

describe('DownloadService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebirdMock.clearAll();

    // Setup mock data
    firebirdMock.setData('c000056', [
      { numpedido: 1, codcliente: 100, dtpedido: '2026-01-15', DT_SINC_ENV: '2026-01-15 10:00:00', DT_SINC_REC: null },
      { numpedido: 2, codcliente: 200, dtpedido: '2026-01-16', DT_SINC_ENV: '2026-01-16 10:00:00', DT_SINC_REC: null },
    ]);

    firebirdMock.setData('c000057', [
      { numpedido: 1, item: 1, codproduto: 1000, quantidade: 10 },
      { numpedido: 1, item: 2, codproduto: 1001, quantidade: 5 },
      { numpedido: 2, item: 1, codproduto: 1002, quantidade: 3 },
    ]);

    firebirdMock.setData('c000007', [
      { codcliente: 100, razao_social: 'Cliente 100' },
      { codcliente: 200, razao_social: 'Cliente 200' },
    ]);

    firebirdMock.setData('c000025', [
      { codproduto: 1000, descricao: 'Produto 1000', USA_BALANCA: '1' },
      { codproduto: 1001, descricao: 'Produto 1001', USA_BALANCA: '1' },
      { codproduto: 1002, descricao: 'Produto 1002', USA_BALANCA: '1' },
    ]);

    // Mock estoque (apenas produtos com USA_BALANCA = '1')
    firebirdMock.setData('c000100', [
      { CODPRODUTO: '1000', ESTOQUE_ATUAL: 50 },
      { CODPRODUTO: '1001', ESTOQUE_ATUAL: 25 },
      { CODPRODUTO: '1002', ESTOQUE_ATUAL: 10 },
    ]);

    // Mock repositórios
    pedidoRepository.getLocalClientes.mockReturnValue([]);
    pedidoRepository.getPedidosForDownload.mockImplementation(async () => firebirdMock.getData('c000056'));
    pedidoRepository.getItensByPedidos.mockImplementation(async (numpedidos) =>
      firebirdMock.getData('c000057').filter(i => numpedidos.includes(i.numpedido))
    );
    pedidoRepository.insertPedidosBatch.mockImplementation(() => ({ changes: 2 }));
    pedidoRepository.insertItensBatch.mockImplementation(() => ({ changes: 3 }));

    clienteRepository.getClientesByCodigos.mockImplementation(async (codigos) =>
      firebirdMock.getData('c000007').filter(c => codigos.includes(c.codcliente))
    );
    clienteRepository.insertClientesBatch.mockImplementation(() => ({ changes: 2 }));

    produtoRepository.getProdutosByCodigos.mockImplementation(async (codigos) =>
      firebirdMock.getData('c000025').filter(p => codigos.includes(p.codproduto))
    );
    produtoRepository.insertProdutosBatch.mockImplementation(() => ({ changes: 3 }));

    // Mock estoqueRepository
    estoqueRepository.getEstoqueParaDownload.mockImplementation(async () => firebirdMock.getData('c000100'));
    estoqueRepository.insertEstoqueBatch.mockImplementation(() => ({ changes: 3 }));

    auditService.logStart.mockReturnValue({ syncId: 'test-sync-id', inicio: new Date().toISOString() });
    auditService.logSuccess.mockImplementation(() => {});
    auditService.logError.mockImplementation(() => {});
  });

  it('deve baixar pedidos, itens, clientes e produtos com sucesso', async () => {
    const result = await downloadService.downloadData();

    expect(result.success).toBe(true);
    expect(result.pedidos).toBe(2);
    expect(result.itens).toBe(3);
    expect(result.clientes).toBe(2);
    expect(result.produtos).toBe(3);
    expect(result.estoque).toBe(3);
    expect(result.totalRegistros).toBe(13); // 2 pedidos + 3 itens + 2 clientes + 3 produtos + 3 estoque
  });

  it('deve pular itens se nenhum pedido foi baixado', async () => {
    pedidoRepository.getPedidosForDownload.mockResolvedValue([]);

    const result = await downloadService.downloadData();

    expect(result.success).toBe(true);
    expect(result.pedidos).toBe(0);
    expect(result.itens).toBe(0);
    expect(pedidoRepository.getItensByPedidos).not.toHaveBeenCalled();
  });

  it('deve filtrar clientes que já existem localmente', async () => {
    pedidoRepository.getLocalClientes.mockReturnValue([{ codcliente: 100 }]);

    // Apenas cliente 200 deve ser baixado
    firebirdMock.setData('c000056', [
      { numpedido: 1, codcliente: 100, DT_SINC_ENV: '2026-01-15 10:00:00' },
      { numpedido: 2, codcliente: 200, DT_SINC_ENV: '2026-01-16 10:00:00' },
    ]);
    firebirdMock.setData('c000057', [
      { numpedido: 2, item: 1, codproduto: 1002, quantidade: 3 },
    ]);

    const result = await downloadService.downloadData();

    expect(result.pedidos).toBe(1); // Apenas cliente 200
    expect(clienteRepository.getClientesByCodigos).toHaveBeenCalledWith([200]);
  });

  it('deve registrar erro na auditoria se falhar', async () => {
    pedidoRepository.getPedidosForDownload.mockRejectedValue(new Error('Firebird connection failed'));

    await expect(downloadService.downloadData()).rejects.toThrow('Firebird connection failed');
    expect(auditService.logError).toHaveBeenCalled();
  });
});