import { downloadService } from '../../src/services/downloadService.js';
import { pedidoRepository } from '../../src/repositories/pedidoRepository.js';
import { clienteRepository } from '../../src/repositories/clienteRepository.js';
import { produtoRepository } from '../../src/repositories/produtoRepository.js';
import { embarqueDownloadRepository } from '../../src/repositories/embarqueDownloadRepository.js';
import { estoqueRepository } from '../../src/repositories/estoqueRepository.js';
import { auditService } from '../../src/services/auditService.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { tableNames } from '../../src/config/database.js';

// Fixa o comportamento do movimento de estoque: so o configBal.ini e
// simulado; qualquer outro path delega ao fs real (env/migrations intactos).
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal();
  const QUEBRA = String.fromCharCode(10);
  const eConfigBal = (p) => String(p).endsWith('configBal.ini');
  return {
    ...actual,
    existsSync: (p) => (eConfigBal(p) ? true : actual.existsSync(p)),
    readFileSync: (p, ...args) =>
      (eConfigBal(p)
        ? '[movimento]' + QUEBRA + 'estoquemove=1' + QUEBRA
        : actual.readFileSync(p, ...args)),
  };
});

describe('DownloadService - Integration', () => {
  beforeEach(() => {
    // Limpa tabelas relevantes
    const tables = [
      tableNames.pedido,
      tableNames.pedidoItem,
      tableNames.cliente,
      tableNames.produto,
      tableNames.embarque,
      tableNames.embarqueCx,
      tableNames.estoque,
      tableNames.sequencia,
      tableNames.syncAudit,
    ];
    tables.forEach(table => {
      try {
        sqliteManager.exec(`DELETE FROM ${table}`);
      } catch { /* ignore if table doesn't exist */ }
    });
    // Reset sequencia table to initial state
    sqliteManager.exec(`
      INSERT OR IGNORE INTO ${tableNames.sequencia} (codigo, tabela, sequencia, unidneg)
      VALUES ('c000032', 'C000032_INS', 0, '000001')
    `);
    // Isolamento entre testes: hashes de movimentacao de estoque
    try { sqliteManager.exec('DELETE FROM stock_movement_processed'); } catch { /* tabela inexistente */ }

    // Mock firebirdPool
    vi.spyOn(firebirdPool, 'getConnection').mockImplementation(() => ({
      detach: vi.fn(),
    }));
    vi.spyOn(firebirdPool, 'beginTransaction').mockResolvedValue({});
    vi.spyOn(firebirdPool, 'commit').mockResolvedValue();
    vi.spyOn(firebirdPool, 'rollback').mockResolvedValue();
    vi.spyOn(firebirdPool, 'query').mockImplementation((sql, params) => {
      // Mock for pedidoRepository.getPedidosForDownload
      // Carga inicial: STATUS='0' + AUTORIZADO='1'. Delta (DT_SINC_ENV IS NULL):
      // pedidos ja marcados no servidor pela 1a sincronizacao -> vazio.
      if (sql.includes('FROM c000056')) {
        if (sql.includes('DT_SINC_ENV IS NULL')) return [];
        return [
          { numpedido: 1, codcliente: 1, dtpedido: '2026-09-01', dtentrega: '2026-09-05', status: 'A', valor_total: 100.0, observacao: 'Test pedido', DT_SINC_REC: null, DT_SINC_ENV: '2026-09-30 10:00:00' },
          { numpedido: 2, codcliente: 2, dtpedido: '2026-09-01', dtentrega: '2026-09-05', status: 'A', valor_total: 200.0, observacao: 'Test pedido 2', DT_SINC_REC: null, DT_SINC_ENV: '2026-09-30 11:00:00' },
        ];
      }
      // Mock for pedidoRepository.getItensByPedidos
      if (sql.includes('FROM c000057')) {
        // Simulate returning items for the given numpedidos
        // We'll return items for numpedido 1 and 2
        return [
          { numpedido: 1, item: 1, codproduto: 100, quantidade: 10, peso_liquido: 5.0, peso_bruto: 5.5, valor_unitario: 10.0, valor_total: 100.0 },
          { numpedido: 1, item: 2, codproduto: 200, quantidade: 5, peso_liquido: 2.0, peso_bruto: 2.2, valor_unitario: 20.0, valor_total: 100.0 },
          { numpedido: 2, item: 1, codproduto: 300, quantidade: 1, peso_liquido: 0.5, peso_bruto: 0.6, valor_unitario: 50.0, valor_total: 50.0 },
        ];
      }
      // Mock for clienteRepository.getClientesByCodigos
      if (sql.includes('FROM c000007')) {
        return [
          { codcliente: 1, razao_social: 'Cliente 1', nome_fantasia: 'Fantasia 1', cnpj_cpf: '12345678000100', ativo: 'S' },
          { codcliente: 2, razao_social: 'Cliente 2', nome_fantasia: 'Fantasia 2', cnpj_cpf: '98765432000100', ativo: 'S' },
        ];
      }
      // Mock for produtoRepository.getProdutosByCodigos
      if (sql.includes('FROM c000025')) {
        // Filtra por USA_BALANCA = '1' - retorna todos os produtos para teste
        // em ambiente controlado
        return [
          { codproduto: 100, descricao: 'Produto 100', unidade: 'UN', ncm: '12345678', cest: '1234567', peso_liquido: 1.5, peso_bruto: 2.0, ativo: 'S', USA_BALANCA: '1' },
          { codproduto: 200, descricao: 'Produto 200', unidade: 'KG', ncm: '87654321', cest: '7654321', peso_liquido: 5.0, peso_bruto: 5.5, ativo: 'S', USA_BALANCA: '1' },
          { codproduto: 300, descricao: 'Produto 300', unidade: 'PC', ncm: '11111111', cest: '1111111', peso_liquido: 0.1, peso_bruto: 0.2, ativo: 'S', USA_BALANCA: '1' },
        ];
      }
      // Mock for estoqueRepository.getEstoqueParaDownload - filtra por USA_BALANCA = 1
      if (sql.includes('FROM c000100') && sql.includes('INNER JOIN')) {
        return [
          { CODPRODUTO: '100', ESTOQUE_ATUAL: 500 },
          { CODPRODUTO: '200', ESTOQUE_ATUAL: 200 },
        ];
      }
      // Mock for embarqueDownloadRepository.getEmbarquesForDownload
      // SQL: 'SELECT * FROM embarque ' (sem WHERE; dedup por CODIGO no service).
      // Linhas no formato ERP (maiusculas).
      if (sql.includes('FROM embarque ')) {
        return [
          { CODIGO: 501, DATAEMISSAO: '2026-09-30', CODIGOCLIENTE: 1, PLACA: 'ABC1234', TIPO: 'S', COD_PRODUTO: 1, QTDEKG: 100.5, QTDEPC: 1, VALOR: 10, DT_SINC_REC: '2026-09-30 10:00:00' },
          { CODIGO: 502, DATAEMISSAO: '2026-09-30', CODIGOCLIENTE: 2, PLACA: 'XYZ789', TIPO: 'S', COD_PRODUTO: 1, QTDEKG: 200.0, QTDEPC: 2, VALOR: 10, DT_SINC_REC: '2026-09-30 11:00:00' },
        ];
      }
      // Mock for embarqueDownloadRepository.getEmbarqueCxForDownload
      // Linhas no formato ERP: CODIGO numerico (vira numembarque local), item=0.
      if (sql.includes('FROM embarquecx')) {
        return [
          { CODIGO: 101, CODIGOPRODUTO: 100, COD_PRODUTO: 100, CODIGOCLIENTE: 1, QTDEPC: 10, QTDECX: 1, QTDEKG: 100.5, TIPO: 'S', DATAEMISSAO: '2026-09-30', DT_SINC_REC: '2026-09-30 10:00:00' },
          { CODIGO: 102, CODIGOPRODUTO: 200, COD_PRODUTO: 200, CODIGOCLIENTE: 1, QTDEPC: 5, QTDECX: 1, QTDEKG: 50.2, TIPO: 'S', DATAEMISSAO: '2026-09-30', DT_SINC_REC: '2026-09-30 10:00:00' },
          { CODIGO: 103, CODIGOPRODUTO: 100, COD_PRODUTO: 100, CODIGOCLIENTE: 2, QTDEPC: 3, QTDECX: 1, QTDEKG: 30.1, TIPO: 'S', DATAEMISSAO: '2026-09-30', DT_SINC_REC: '2026-09-30 11:00:00' },
        ];
      }
      // Default empty
      return [];
    });
    vi.spyOn(firebirdPool, 'queryInTransaction').mockResolvedValue([]);
    vi.spyOn(firebirdPool, 'executeProcedure').mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('downloadData should download pedidos, itens, clientes, produtos, embarques and caixa, and update local tables', async () => {
    const result = await downloadService.downloadData();

    expect(result.success).toBe(true);
    expect(result.pedidos).toBe(2);
    expect(result.itens).toBe(3);
    expect(result.clientes).toBe(2);
    expect(result.produtos).toBe(3);
    expect(result.estoque).toBe(2);
    // Note: embarques e caixas so sao baixados depois do upload, nao no download inicial
    // Total: 2 pedidos + 3 itens + 2 clientes + 3 produtos + 2 estoque = 12
    expect(result.totalRegistros).toBe(12);

    // Verify pedidos inserted
    let pedidos = sqliteManager.all(`SELECT * FROM ${tableNames.pedido} ORDER BY numpedido`);
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0]).toMatchObject({
      numpedido: 1,
      codcliente: 1,
      dtpedido: '2026-09-01',
      dtentrega: '2026-09-05',
      status: 'A',
      valor_total: 100.0,
      observacao: 'Test pedido',
      DT_SINC_ENV: '2026-09-30 10:00:00',
    });
    expect(pedidos[1]).toMatchObject({
      numpedido: 2,
      codcliente: 2,
      dtpedido: '2026-09-01',
      dtentrega: '2026-09-05',
      status: 'A',
      valor_total: 200.0,
      observacao: 'Test pedido 2',
      DT_SINC_ENV: '2026-09-30 11:00:00',
    });

    // Verify itens inserted
    let itens = sqliteManager.all(`SELECT * FROM ${tableNames.pedidoItem} WHERE numpedido IN (1, 2) ORDER BY numpedido, item`);
    expect(itens).toHaveLength(3);
    expect(itens[0]).toMatchObject({
      numpedido: 1,
      item: 1,
      codproduto: 100,
      quantidade: 10,
      peso_liquido: 5.0,
      peso_bruto: 5.5,
      valor_unitario: 10.0,
      valor_total: 100.0,
    });
    expect(itens[1]).toMatchObject({
      numpedido: 1,
      item: 2,
      codproduto: 200,
      quantidade: 5,
      peso_liquido: 2.0,
      peso_bruto: 2.2,
      valor_unitario: 20.0,
      valor_total: 100.0,
    });
    expect(itens[2]).toMatchObject({
      numpedido: 2,
      item: 1,
      codproduto: 300,
      quantidade: 1,
      peso_liquido: 0.5,
      peso_bruto: 0.6,
      valor_unitario: 50.0,
      valor_total: 50.0,
    });

    // Verify clientes inserted
    let clientes = sqliteManager.all(`SELECT * FROM ${tableNames.cliente} ORDER BY codcliente`);
    expect(clientes).toHaveLength(2);
    expect(clientes[0]).toMatchObject({
      codcliente: 1,
      razao_social: 'Cliente 1',
      nome_fantasia: 'Fantasia 1',
      cnpj_cpf: '12345678000100',
      ativo: 'S',
    });
    expect(clientes[1]).toMatchObject({
      codcliente: 2,
      razao_social: 'Cliente 2',
      nome_fantasia: 'Fantasia 2',
      cnpj_cpf: '98765432000100',
      ativo: 'S',
    });

    // Verify produtos inserted
    let produtos = sqliteManager.all(`SELECT * FROM ${tableNames.produto} ORDER BY codproduto`);
    expect(produtos).toHaveLength(3);
    expect(produtos[0]).toMatchObject({
      codproduto: 100,
      descricao: 'Produto 100',
      unidade: 'UN',
      ncm: '12345678',
      cest: '1234567',
      peso_liquido: 1.5,
      peso_bruto: 2.0,
      ativo: 'S',
    });
    expect(produtos[1]).toMatchObject({
      codproduto: 200,
      descricao: 'Produto 200',
      unidade: 'KG',
      ncm: '87654321',
      cest: '7654321',
      peso_liquido: 5.0,
      peso_bruto: 5.5,
      ativo: 'S',
    });
    expect(produtos[2]).toMatchObject({
      codproduto: 300,
      descricao: 'Produto 300',
      unidade: 'PC',
      ncm: '11111111',
      cest: '1111111',
      peso_liquido: 0.1,
      peso_bruto: 0.2,
      ativo: 'S',
    });

    // Verify embarques inserted (contrato atual: colunas espelho do ERP,
    // status='S' fixo, numembarque auto-atribuido pela PK local)
    let embarques = sqliteManager.all(`SELECT * FROM ${tableNames.embarque} WHERE status = 'S' ORDER BY numembarque`);
    expect(embarques).toHaveLength(2);
    expect(embarques[0]).toMatchObject({
      dtembarque: '2026-09-30',
      codcliente: 1,
      placa: 'ABC1234',
      status: 'S',
      codigo: '501',
      dt_sinc_rec: '2026-09-30 10:00:00',
    });
    expect(embarques[1]).toMatchObject({
      dtembarque: '2026-09-30',
      codcliente: 2,
      placa: 'XYZ789',
      status: 'S',
      codigo: '502',
      dt_sinc_rec: '2026-09-30 11:00:00',
    });

    // Verify caixas inserted (contrato atual: numembarque = CODIGO do ERP,
    // item = 0, colunas mobile como quantidade/lote ficam NULL)
    let caixas = sqliteManager.all(`SELECT * FROM ${tableNames.embarqueCx} WHERE status = 'S' ORDER BY numembarque, item`);
    expect(caixas).toHaveLength(3);
    expect(caixas[0]).toMatchObject({
      numembarque: 101,
      item: 0,
      codproduto: 100,
      status: 'S',
      codigo: '101',
      dt_sinc_rec: '2026-09-30 10:00:00',
    });
    expect(caixas[1]).toMatchObject({
      numembarque: 102,
      item: 0,
      codproduto: 200,
      status: 'S',
      codigo: '102',
      dt_sinc_rec: '2026-09-30 10:00:00',
    });
    expect(caixas[2]).toMatchObject({
      numembarque: 103,
      item: 0,
      codproduto: 100,
      status: 'S',
      codigo: '103',
      dt_sinc_rec: '2026-09-30 11:00:00',
    });

    // Verify that the audit service was called
    // We can't easily mock the auditService because it's a singleton, but we can check that the sync_audit table has entries
    let audit = sqliteManager.all(`SELECT * FROM ${tableNames.syncAudit} WHERE tipo = 'DOWNLOAD'`);
    expect(audit).toHaveLength(1);
    expect(audit[0].tipo).toBe('DOWNLOAD');
    expect(audit[0].qtd_registros).toBe(result.totalRegistros);
  });

  test('downloadData should not download duplicates (idempotency)', async () => {
    // First download
    await downloadService.downloadData();

    // Second download with the same data - should not download anything new because local already has the data
    const result = await downloadService.downloadData();

    expect(result.success).toBe(true);
    // Delta de pedidos: 0 (ja marcados no servidor na 1a sincronizacao).
    // Sem pedidos novos, os ITENS sao pulados.
    expect(result.pedidos).toBe(0);
    expect(result.itens).toBe(0);
    // Cadastros complementares sao re-atualizados a partir das referencias
    // locais (INSERT OR REPLACE: sem duplicatas) - mesmo comportamento
    // observado em runtime ("clientes:11, produtos:6" com "pedidos:0").
    expect(result.clientes).toBe(2);
    expect(result.produtos).toBe(3);
    // Embarques/caixas sao deduplicados por CODIGO no service: nada novo.
    expect(result.totalRegistros).toBe(5); // 2 clientes + 3 produtos

    // Verify that the audit service logged the second download (5 registros)
    let audit = sqliteManager.all(`SELECT * FROM ${tableNames.syncAudit} WHERE tipo = 'DOWNLOAD'`);
    expect(audit).toHaveLength(2); // two download operations
    expect(audit[1].qtd_registros).toBe(5);
  });
});