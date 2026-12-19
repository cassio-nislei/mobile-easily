import { embarqueRepository } from '../../src/repositories/embarqueRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { tableNames } from '../../src/config/database.js';

describe('EmbarqueRepository', () => {
  beforeEach(() => {
    // Limpa tabelas relevantes
    sqliteManager.exec(`DELETE FROM ${tableNames.embarque}`);
    sqliteManager.exec(`DELETE FROM ${tableNames.embarqueCx}`);
    sqliteManager.exec(`DELETE FROM ${tableNames.sequencia}`);
    // Reset sequencia table to initial state
    sqliteManager.exec(`
      INSERT OR IGNORE INTO ${tableNames.sequencia} (codigo, tabela, sequencia, unidneg)
      VALUES ('c000032', 'C000032_INS', 0, '000001')
    `);
  });

  describe('Local SQLite operations', () => {
    test('insertEmbarque should insert a new embarque and return the inserted data', () => {
      const embarque = {
        dtembarque: '2026-09-30',
        codcliente: 123,
        placa_veiculo: 'ABC1234',
        motorista: 'John Doe',
        observacao: 'Test embarque',
      };

      const result = embarqueRepository.insertEmbarque(embarque);

      expect(result).toMatchObject({
        numembarque: expect.any(Number),
        dtembarque: '2026-09-30',
        codcliente: 123,
        placa_veiculo: 'ABC1234',
        motorista: 'John Doe',
        observacao: 'Test embarque',
        status: 'N',
      });

      // Verify in database
      const row = sqliteManager.get(`SELECT * FROM ${tableNames.embarque} WHERE numembarque = ?`, [result.numembarque]);
      expect(row).toMatchObject({
        numembarque: result.numembarque,
        dtembarque: '2026-09-30',
        codcliente: 123,
        placa_veiculo: 'ABC1234',
        motorista: 'John Doe',
        observacao: 'Test embarque',
        status: 'N',
      });
    });

    test('insertCaixa should insert a new caixa and return the inserted data', () => {
      // First insert an embarque to get a numembarque
      const embarque = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 123,
      });

      const caixa = {
        numembarque: embarque.numembarque,
        item: 1,
        codproduto: 456,
        quantidade: 10,
        peso_liquido: 5.5,
        peso_bruto: 6.0,
        lote: 'LOT123',
        validade: '2027-01-01',
        status: 'N',
      };

      const result = embarqueRepository.insertCaixa(caixa);

      expect(result).toMatchObject({
        numembarque: caixa.numembarque,
        item: caixa.item,
        codproduto: caixa.codproduto,
        quantidade: caixa.quantidade,
        peso_liquido: caixa.peso_liquido,
        peso_bruto: caixa.peso_bruto,
        lote: caixa.lote,
        validade: caixa.validade,
        status: caixa.status,
      });

      // Verify in database
      const row = sqliteManager.get(
        `SELECT * FROM ${tableNames.embarqueCx} WHERE numembarque = ? AND item = ?`,
        [caixa.numembarque, caixa.item]
      );
      expect(row).toMatchObject({
        numembarque: caixa.numembarque,
        item: caixa.item,
        codproduto: caixa.codproduto,
        quantidade: caixa.quantidade,
        peso_liquido: caixa.peso_liquido,
        peso_bruto: caixa.peso_bruto,
        lote: caixa.lote,
        validade: caixa.validade,
        status: caixa.status,
      });
    });

    test('getEmbarquesPendentes should return embarques with status N', () => {
      // Insert two embarques - one will be status N (default), one we'll manually update to S
      const embarqueN = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 123,
      });
      const embarqueS = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 456,
      });

      // Verify both are inserted with status N
      let rowN = sqliteManager.get(
        `SELECT status FROM ${tableNames.embarque} WHERE numembarque = ?`,
        [embarqueN.numembarque]
      );
      let rowS = sqliteManager.get(
        `SELECT status FROM ${tableNames.embarque} WHERE numembarque = ?`,
        [embarqueS.numembarque]
      );
      expect(rowN.status).toBe('N');
      expect(rowS.status).toBe('N');

      // Manually update the second one to status S for the test
      sqliteManager.run(
        `UPDATE ${tableNames.embarque} SET status = 'S' WHERE numembarque = ?`,
        [embarqueS.numembarque]
      );

      // Verify the update
      rowS = sqliteManager.get(
        `SELECT status FROM ${tableNames.embarque} WHERE numembarque = ?`,
        [embarqueS.numembarque]
      );
      expect(rowS.status).toBe('S');

      const pendentes = embarqueRepository.getEmbarquesPendentes();
      expect(pendentes).toHaveLength(1);
      expect(pendentes[0]).toMatchObject({
        status: 'N',
        codcliente: 123,
      });
    });

    test('getCaixasPendentes should return caixas with status N for given numembarques', () => {
      // Insert an embarque
      const embarque = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 123,
      });

      // Insert two caixas for the embarque, one N and one S
      embarqueRepository.insertCaixa({
        numembarque: embarque.numembarque,
        item: 1,
        codproduto: 456,
        status: 'N',
      });
      embarqueRepository.insertCaixa({
        numembarque: embarque.numembarque,
        item: 2,
        codproduto: 456,
        status: 'S',
      });

      // Insert a caixa for a different embarque (should not be returned)
      const embarque2 = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 789,
      });
      embarqueRepository.insertCaixa({
        numembarque: embarque2.numembarque,
        item: 1,
        codproduto: 456,
        status: 'N',
      });

      const pendentes = embarqueRepository.getCaixasPendentes([embarque.numembarque]);
      expect(pendentes).toHaveLength(1);
      expect(pendentes[0]).toMatchObject({
        numembarque: embarque.numembarque,
        item: 1,
        status: 'N',
      });
    });

    test('updateEmbarquesStatusSincronizado should update status to S for given numembarques', () => {
      const embarque1 = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 123,
      });
      const embarque2 = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 456,
      });

      const result = embarqueRepository.updateEmbarquesStatusSincronizado([embarque1.numembarque, embarque2.numembarque]);
      expect(result.changes).toBe(2);

      // Verify status updated
      const rows = sqliteManager.all(`SELECT numembarque, status FROM ${tableNames.embarque} WHERE numembarque IN (?, ?)`, [embarque1.numembarque, embarque2.numembarque]);
      expect(rows).toHaveLength(2);
      expect(rows.every(r => r.status === 'S')).toBe(true);
    });

    test('updateCaixasStatusSincronizado should update status to S for given caixas', () => {
      const embarque = embarqueRepository.insertEmbarque({
        dtembarque: '2026-09-30',
        codcliente: 123,
      });
      const caixa1 = embarqueRepository.insertCaixa({
        numembarque: embarque.numembarque,
        item: 1,
        codproduto: 456,
      });
      const caixa2 = embarqueRepository.insertCaixa({
        numembarque: embarque.numembarque,
        item: 2,
        codproduto: 456,
      });

      const result = embarqueRepository.updateCaixasStatusSincronizado([caixa1, caixa2]);
      expect(result.changes).toBe(2);

      // Verify status updated
      const rows = sqliteManager.all(
        `SELECT numembarque, item, status FROM ${tableNames.embarqueCx} WHERE numembarque = ? AND item IN (?, ?)`,
        [embarque.numembarque, caixa1.item, caixa2.item]
      );
      expect(rows).toHaveLength(2);
      expect(rows.every(r => r.status === 'S')).toBe(true);
    });
  });

  describe('Firebird operations (mocked)', () => {
    beforeEach(() => {
      // Mock firebirdPool
      vi.spyOn(firebirdPool, 'getConnection').mockImplementation(() =>
        Promise.resolve({
          detach: vi.fn(),
        })
      );
      vi.spyOn(firebirdPool, 'beginTransaction').mockImplementation(() =>
        Promise.resolve({})
      );
      vi.spyOn(firebirdPool, 'commit').mockImplementation(() =>
        Promise.resolve()
      );
      vi.spyOn(firebirdPool, 'rollback').mockImplementation(() =>
        Promise.resolve()
      );
      vi.spyOn(firebirdPool, 'queryInTransaction').mockImplementation((transaction, sql, params) => {
        // console.log('queryInTransaction called with:', transaction, sql, params);
        return Promise.resolve([{ CODIGO: 123 }]);
      });
      vi.spyOn(firebirdPool, 'query').mockImplementation((sql, params) => {
        // console.log('query called with:', sql, params);
        return Promise.resolve([{ CODIGO: 123 }]);
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    test('insertEmbarqueFirebird should call queryInTransaction with correct parameters', async () => {
      const transaction = {};
      const embarque = {
        dtembarque: '2026-09-30',
        codcliente: 123,
        placa_veiculo: 'ABC1234',
        motorista: 'John Doe',
        observacao: 'Test embarque',
      };

      await embarqueRepository.insertEmbarqueFirebird(transaction, embarque);

      expect(firebirdPool.queryInTransaction).toHaveBeenCalled();
      const callArgs = firebirdPool.queryInTransaction.mock.calls[0];
      // Contrato atual: queryInTransaction(transaction, sql, params)
      expect(callArgs[1]).toContain('INSERT INTO EMBARQUE');
      const params = callArgs[2];
      expect(params[0]).toBe('2026-09-30');  // DTembarque
      expect(params[1]).toBe(123);            // CODIGOCLIENTE
      expect(params[2]).toBeNull();           // CODIGO (gerado pelo trigger)
      expect(params[5]).toBe('ABC1234');      // PLACA
      expect(params[6]).toBe('2026-09-30');   // DATAEMISSAO
      expect(params[9]).toBe(123);            // CODIGOCLIENTE (coluna 2)
      expect(params[21]).toBe('S');           // TIPO
      expect(params[27]).toBe('000001');      // UNIDNEG
    });

    test('insertCaixaFirebird should call queryInTransaction and return the generated CODIGO', async () => {
      const transaction = {};
      const caixa = {
        numembarque: 1,
        item: 1,
        codproduto: 456,
        quantidade: 10,
        peso_liquido: 5.5,
        peso_bruto: 6.0,
        lote: 'LOT123',
        validade: '2027-01-01',
        status: 'N',
        codcliente: 123,
        gtinfrigo: 'GTIN123',
        unidneg: '000001',
      };

      const result = await embarqueRepository.insertCaixaFirebird(transaction, caixa);

      expect(result).toBe(123); // from mock

      expect(firebirdPool.queryInTransaction).toHaveBeenCalled();
      const callArgs = firebirdPool.queryInTransaction.mock.calls[0];
      expect(callArgs[1]).toContain('INSERT INTO EMBARQUECX');
      expect(callArgs[1]).toContain('RETURNING CODIGO');
      const params = callArgs[2];
      expect(params[0]).toBe(1);             // NUMEmbarque
      expect(params[1]).toBe(1);             // ITEM
      expect(params[2]).toBe(456);           // CODIGOPRODUTO
      expect(params[3]).toBeNull();          // CODIGO (gerado pelo trigger)
      expect(params[4]).toBe(1);             // CODPEDIDO = numembarque
      expect(params[10]).toBe(123);          // CODIGOCLIENTE
      expect(params[11]).toBe(10);           // QTDEPC
      expect(params[12]).toBe(1);            // QTDECX
      expect(params[13]).toBe(5.5);          // QTDEKG
      expect(params[15]).toBe('GTIN123');    // GTINFRIGO
      expect(params[28]).toBe('000001');     // UNIDNEG
    });

    test('findCaixaCodigoByGtinfrigoNumembarque should return CODIGO when found', async () => {
      const result = await embarqueRepository.findCaixaCodigoByGtinfrigoNumembarque('GTIN123', 1);
      expect(result).toBe(123);
      expect(firebirdPool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT CODIGO FROM EMBARQUECX'),
        ['GTIN123', 1]
      );
    });

    test('findCaixaCodigoByGtinfrigoNumembarque should return null when not found', async () => {
      firebirdPool.query.mockResolvedValueOnce([]);
      const result = await embarqueRepository.findCaixaCodigoByGtinfrigoNumembarque('GTIN999', 1);
      expect(result).toBeNull();
    });
  });
});