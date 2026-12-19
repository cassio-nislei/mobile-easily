import { vi } from 'vitest';
import { pedidoRepository } from '../../src/repositories/pedidoRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { tableNames } from '../../src/config/database.js';

describe('PedidoRepository', () => {
  beforeEach(() => {
    // Limpa tabelas relevantes
    sqliteManager.exec(`DELETE FROM ${tableNames.pedido}`);
    sqliteManager.exec(`DELETE FROM ${tableNames.pedidoItem}`);
    sqliteManager.exec(`DELETE FROM ${tableNames.cliente}`);
    sqliteManager.exec(`DELETE FROM ${tableNames.produto}`);
  });

  describe('Local SQLite operations', () => {
    test('getLastLocalSyncRec should return the maximum DT_SINC_REC or null if none', () => {
      // Initially null
      let result = pedidoRepository.getLastLocalSyncRec();
      expect(result).toBeNull;
      expect(result?.ultima).toBeUndefined;

      // Insert a pedido with DT_SINC_REC
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);
      result = pedidoRepository.getLastLocalSyncRec();
      expect(result?.ultima).toBe('2026-09-30 10:00:00');

      // Insert another with a later DT_SINC_REC
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (2, 2, '2026-09-01', '2026-09-05', 'A', 200.0, 'Test 2', '2026-09-30 11:00:00', '2026-09-30 11:00:00')
      `);
      result = pedidoRepository.getLastLocalSyncRec();
      expect(result?.ultima).toBe('2026-09-30 11:00:00');
    });

    test('getLocalClientes should return distinct codcliente', () => {
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (2, 1, '2026-09-01', '2026-09-05', 'A', 200.0, 'Test 2', '2026-09-30 11:00:00', '2026-09-30 11:00:00')
      `);
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (3, 2, '2026-09-01', '2026-09-05', 'A', 150.0, 'Test 3', '2026-09-30 12:00:00', '2026-09-30 12:00:00')
      `);

      const clientes = pedidoRepository.getLocalClientes();
      expect(clientes).toHaveLength(2);
      expect(clientes).toContainEqual({ codcliente: 1 });
      expect(clientes).toContainEqual({ codcliente: 2 });
    });

    test('getLocalNumPedidos should return distinct numpedido', () => {
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (2, 1, '2026-09-01', '2026-09-05', 'A', 200.0, 'Test 2', '2026-09-30 11:00:00', '2026-09-30 11:00:00')
      `);
      sqliteManager.run(`
        INSERT OR REPLACE INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (2, 2, '2026-09-01', '2026-09-05', 'A', 150.0, 'Test 3', '2026-09-30 12:00:00', '2026-09-30 12:00:00')
      `); // duplicate numpedido (PK local: OR REPLACE simula re-download)

      const numPedidos = pedidoRepository.getLocalNumPedidos();
      expect(numPedidos).toHaveLength(2);
      expect(numPedidos).toContain(1);
      expect(numPedidos).toContain(2);
    });

    test('insertPedidosBatch should insert or replace pedidos in lote', () => {
      const pedidos = [
        {
          numpedido: 1,
          codcliente: 1,
          dtpedido: '2026-09-01',
          dtentrega: '2026-09-05',
          status: 'A',
          valor_total: 100.0,
          observacao: 'Test',
          DT_SINC_ENV: '2026-09-30 10:00:00',
        },
        {
          numpedido: 2,
          codcliente: 2,
          dtpedido: '2026-09-01',
          dtentrega: '2026-09-05',
          status: 'A',
          valor_total: 200.0,
          observacao: 'Test 2',
          DT_SINC_ENV: '2026-09-30 11:00:00',
        },
      ];

      const result = pedidoRepository.insertPedidosBatch(pedidos);
      expect(result.changes).toBe(2);

      // Verify inserted
      let rows = sqliteManager.all(`SELECT * FROM ${tableNames.pedido} ORDER BY numpedido`);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        numpedido: 1,
        codcliente: 1,
        dtpedido: '2026-09-01',
        dtentrega: '2026-09-05',
        status: 'A',
        valor_total: 100.0,
        observacao: 'Test',
        DT_SINC_ENV: '2026-09-30 10:00:00',
      });
      expect(rows[1]).toMatchObject({
        numpedido: 2,
        codcliente: 2,
        dtpedido: '2026-09-01',
        dtentrega: '2026-09-05',
        status: 'A',
        valor_total: 200.0,
        observacao: 'Test 2',
        DT_SINC_ENV: '2026-09-30 11:00:00',
      });

      // Now update one and insert a new one
      const pedidos2 = [
        {
          numpedido: 1,
          codcliente: 1,
          dtpedido: '2026-09-01',
          dtentrega: '2026-09-05',
          status: 'A',
          valor_total: 150.0, // changed
          observacao: 'Test updated',
          DT_SINC_ENV: '2026-09-30 12:00:00',
        },
        {
          numpedido: 3,
          codcliente: 3,
          dtpedido: '2026-09-01',
          dtentrega: '2026-09-05',
          status: 'A',
          valor_total: 300.0,
          observacao: 'Test 3',
          DT_SINC_ENV: '2026-09-30 13:00:00',
        },
      ];

      const result2 = pedidoRepository.insertPedidosBatch(pedidos2);
      expect(result2.changes).toBe(2); // one update, one insert

      rows = sqliteManager.all(`SELECT * FROM ${tableNames.pedido} ORDER BY numpedido`);
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        numpedido: 1,
        valor_total: 150.0,
        observacao: 'Test updated',
        DT_SINC_ENV: '2026-09-30 12:00:00',
      });
      expect(rows[1]).toMatchObject({
        numpedido: 2,
        valor_total: 200.0,
        observacao: 'Test 2',
        DT_SINC_ENV: '2026-09-30 11:00:00',
      });
      expect(rows[2]).toMatchObject({
        numpedido: 3,
        valor_total: 300.0,
        observacao: 'Test 3',
        DT_SINC_ENV: '2026-09-30 13:00:00',
      });
    });

    test('insertItensBatch should insert or replace itens in lote', () => {
      // First insert a pedido
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);

      const itens = [
        {
          numpedido: 1,
          item: 1,
          codproduto: 100,
          quantidade: 10,
          peso_liquido: 5.0,
          peso_bruto: 5.5,
          valor_unitario: 10.0,
          valor_total: 100.0,
        },
        {
          numpedido: 1,
          item: 2,
          codproduto: 200,
          quantidade: 5,
          peso_liquido: 2.0,
          peso_bruto: 2.2,
          valor_unitario: 20.0,
          valor_total: 100.0,
        },
      ];

      const result = pedidoRepository.insertItensBatch(itens);
      expect(result.changes).toBe(2);

      // Verify inserted
      let rows = sqliteManager.all(`SELECT * FROM ${tableNames.pedidoItem} WHERE numpedido = 1 ORDER BY item`);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        numpedido: 1,
        item: 1,
        codproduto: 100,
        quantidade: 10,
        peso_liquido: 5.0,
        peso_bruto: 5.5,
        valor_unitario: 10.0,
        valor_total: 100.0,
      });
      expect(rows[1]).toMatchObject({
        numpedido: 1,
        item: 2,
        codproduto: 200,
        quantidade: 5,
        peso_liquido: 2.0,
        peso_bruto: 2.2,
        valor_unitario: 20.0,
        valor_total: 100.0,
      });

      // Update one and add a new one
      const itens2 = [
        {
          numpedido: 1,
          item: 1,
          codproduto: 100,
          quantidade: 15, // changed
          peso_liquido: 7.5,
          peso_bruto: 8.0,
          valor_unitario: 10.0,
          valor_total: 150.0,
        },
        {
          numpedido: 1,
          item: 3,
          codproduto: 300,
          quantidade: 1,
          peso_liquido: 0.5,
          peso_bruto: 0.6,
          valor_unitario: 50.0,
          valor_total: 50.0,
        },
      ];

      const result2 = pedidoRepository.insertItensBatch(itens2);
      expect(result2.changes).toBe(2); // one update, one insert

      rows = sqliteManager.all(`SELECT * FROM ${tableNames.pedidoItem} WHERE numpedido = 1 ORDER BY item`);
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        numpedido: 1,
        item: 1,
        quantidade: 15,
        peso_liquido: 7.5,
        peso_bruto: 8.0,
        valor_total: 150.0,
      });
      expect(rows[1]).toMatchObject({
        numpedido: 1,
        item: 2,
        quantidade: 5,
        peso_liquido: 2.0,
        peso_bruto: 2.2,
        valor_total: 100.0,
      });
      expect(rows[2]).toMatchObject({
        numpedido: 1,
        item: 3,
        quantidade: 1,
        peso_liquido: 0.5,
        peso_bruto: 0.6,
        valor_total: 50.0,
      });
    });

    test('getRecentPedidos should return numpedidos ordered by DT_SINC_REC descending', () => {
      // Insert three pedidos with different DT_SINC_REC
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (2, 2, '2026-09-01', '2026-09-05', 'A', 200.0, 'Test 2', '2026-09-30 11:00:00', '2026-09-30 11:00:00')
      `);
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (3, 3, '2026-09-01', '2026-09-05', 'A', 300.0, 'Test 3', '2026-09-30 09:00:00', '2026-09-30 09:00:00')
      `);

      const recent = pedidoRepository.getRecentPedidos(2);
      expect(recent).toHaveLength(2);
      expect(recent[0].numpedido).toBe(2); // most recent
      expect(recent[1].numpedido).toBe(1); // second most recent
    });
  });

  describe('Firebird operations (mocked)', () => {
    let firebirdQueries;

    beforeEach(() => {
      // Mock firebirdPool: registra cada SQL para validar as regras de download
      firebirdQueries = [];
      vi.spyOn(firebirdPool, 'query').mockImplementation((sql) => {
        firebirdQueries.push(sql);
        // Pedidos no formato ERP (c000056): so baixam STATUS='0' + AUTORIZADO='1'
        if (sql.includes(`FROM ${tableNames.pedido}`)) {
          const delta = sql.includes('DT_SINC_ENV IS NULL');
          return delta
            ? [
                { CODIGO: '000002', CODCLIENTE: '000002', DATA: '2026-09-01', DT_PREVISTA: '2026-09-05', STATUS: '0', AUTORIZADO: '1', TOTAL: 200.0, OBS1: 'Test 2', DT_SINC_ENV: null },
              ]
            : [
                { CODIGO: '000001', CODCLIENTE: '000001', DATA: '2026-09-01', DT_PREVISTA: '2026-09-05', STATUS: '0', AUTORIZADO: '1', TOTAL: 100.0, OBS1: 'Test', DT_SINC_ENV: null },
                { CODIGO: '000002', CODCLIENTE: '000002', DATA: '2026-09-01', DT_PREVISTA: '2026-09-05', STATUS: '0', AUTORIZADO: '1', TOTAL: 200.0, OBS1: 'Test 2', DT_SINC_ENV: null },
              ];
        }
        // Itens no formato ERP (c000057)
        if (sql.includes(`FROM ${tableNames.pedidoItem}`)) {
          return [
            { CODORCAMENTO: '000001', ITEM: 1, CODPRODUTO: '000100', QTDE: 10, PESO_LIQUIDO: 5.0, PESO_BRUTO: 5.5, UNITARIO: 10.0, TOTAL: 100.0 },
            { CODORCAMENTO: '000001', ITEM: 2, CODPRODUTO: '000200', QTDE: 5, PESO_LIQUIDO: 2.0, PESO_BRUTO: 2.2, UNITARIO: 20.0, TOTAL: 100.0 },
            { CODORCAMENTO: '000002', ITEM: 1, CODPRODUTO: '000300', QTDE: 1, PESO_LIQUIDO: 0.5, PESO_BRUTO: 0.6, UNITARIO: 50.0, TOTAL: 50.0 },
          ];
        }
        return [];
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    test('getPedidosForDownload (carga inicial) deve trazer apenas pedidos com STATUS 0 e AUTORIZADO 1', async () => {
      const pedidos = await pedidoRepository.getPedidosForDownload([]);
      expect(pedidos).toHaveLength(2);
      expect(pedidos[0].numpedido).toBe(1);
      expect(pedidos[1].numpedido).toBe(2);

      const sqlCarga = firebirdQueries[0];
      expect(sqlCarga).toContain(`FROM ${tableNames.pedido}`);
      expect(sqlCarga).toContain("STATUS = '0'");
      expect(sqlCarga).toContain("AUTORIZADO = '1'");
      expect(sqlCarga).not.toContain('DT_SINC_ENV IS NULL');
    });

    test('getPedidosForDownload (delta) deve filtrar por DT_SINC_ENV IS NULL + STATUS 0 + AUTORIZADO 1', async () => {
      // Simula pedido 1 ja existente no SQLite local
      sqliteManager.run(`
        INSERT INTO ${tableNames.pedido} (numpedido, codcliente, dtpedido, dtentrega, status, valor_total, observacao, DT_SINC_REC, DT_SINC_ENV)
        VALUES (1, 1, '2026-09-01', '2026-09-05', 'A', 100.0, 'Test', '2026-09-30 10:00:00', '2026-09-30 10:00:00')
      `);

      const pedidos = await pedidoRepository.getPedidosForDownload([1]);
      expect(pedidos).toHaveLength(1);
      expect(pedidos[0].numpedido).toBe(2);

      const sqlDelta = firebirdQueries.find((sql) => sql.includes('DT_SINC_ENV IS NULL'));
      expect(sqlDelta).toBeDefined();
      expect(sqlDelta).toContain("STATUS = '0'");
      expect(sqlDelta).toContain("AUTORIZADO = '1'");
    });

    test('getItensByPedidos should return items for the given numpedidos in chunks', async () => {
      const itens = await pedidoRepository.getItensByPedidos([1, 2]);
      expect(itens).toHaveLength(3);
      expect(itens[0].numpedido).toBe(1);
      expect(itens[1].numpedido).toBe(1);
      expect(itens[2].numpedido).toBe(2);
    });
  });
});
