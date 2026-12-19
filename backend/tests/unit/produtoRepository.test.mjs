import { produtoRepository } from '../../src/repositories/produtoRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { tableNames } from '../../src/config/database.js';

describe('ProdutoRepository', () => {
  beforeEach(() => {
    // Limpa tabelas relevantes
    sqliteManager.exec(`DELETE FROM ${tableNames.produto}`);
  });

  describe('Local SQLite operations', () => {
    test('insertProdutosBatch should insert or replace produtos in lote', () => {
      const produtos = [
        {
          codproduto: 1,
          descricao: 'Produto 1',
          unidade: 'UN',
          ncm: '12345678',
          cest: '1234567',
          peso_liquido: 1.5,
          peso_bruto: 2.0,
          ativo: 'S',
        },
        {
          codproduto: 2,
          descricao: 'Produto 2',
          unidade: 'KG',
          ncm: '87654321',
          cest: '7654321',
          peso_liquido: 5.0,
          peso_bruto: 5.5,
          ativo: 'S',
        },
      ];

      const result = produtoRepository.insertProdutosBatch(produtos);
      expect(result.changes).toBe(2);

      // Verify inserted
      let rows = sqliteManager.all(`SELECT * FROM ${tableNames.produto} ORDER BY codproduto`);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        codproduto: 1,
        descricao: 'Produto 1',
        unidade: 'UN',
        ncm: '12345678',
        cest: '1234567',
        peso_liquido: 1.5,
        peso_bruto: 2.0,
        ativo: 'S',
      });
      expect(rows[1]).toMatchObject({
        codproduto: 2,
        descricao: 'Produto 2',
        unidade: 'KG',
        ncm: '87654321',
        cest: '7654321',
        peso_liquido: 5.0,
        peso_bruto: 5.5,
        ativo: 'S',
      });

      // Now update one and insert a new one
      const produtos2 = [
        {
          codproduto: 1,
          descricao: 'Produto 1 Atualizado',
          unidade: 'UN',
          ncm: '12345678',
          cest: '1234567',
          peso_liquido: 1.5,
          peso_bruto: 2.0,
          ativo: 'N', // changed
        },
        {
          codproduto: 3,
          descricao: 'Produto 3',
          unidade: 'LT',
          ncm: '11111111',
          cest: '1111111',
          peso_liquido: 10.0,
          peso_bruto: 10.5,
          ativo: 'S',
        },
      ];

      const result2 = produtoRepository.insertProdutosBatch(produtos2);
      expect(result2.changes).toBe(2); // one update, one insert

      rows = sqliteManager.all(`SELECT * FROM ${tableNames.produto} ORDER BY codproduto`);
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        codproduto: 1,
        descricao: 'Produto 1 Atualizado',
        ativo: 'N',
      });
      expect(rows[1]).toMatchObject({
        codproduto: 2,
        descricao: 'Produto 2',
        ativo: 'S',
      });
      expect(rows[2]).toMatchObject({
        codproduto: 3,
        descricao: 'Produto 3',
        ativo: 'S',
      });
    });
  });

  describe('Firebird operations (mocked)', () => {
    beforeEach(() => {
      // Mock firebirdPool
      vi.spyOn(firebirdPool, 'query').mockImplementation((sql, params) => {
        if (sql.includes('WHERE CODIGO IN')) {
          // Simulate returning produtos for the given codproduto
          return [
            { codproduto: 1, descricao: 'Produto 1', unidade: 'UN', ncm: '12345678', cest: '1234567', peso_liquido: 1.5, peso_bruto: 2.0, ativo: 'S' },
            { codproduto: 2, descricao: 'Produto 2', unidade: 'KG', ncm: '87654321', cest: '7654321', peso_liquido: 5.0, peso_bruto: 5.5, ativo: 'S' },
          ];
        }
        if (sql.includes('WHERE ativo = ')) {
          return [
            { codproduto: 1, descricao: 'Produto 1', unidade: 'UN', ncm: '12345678', cest: '1234567', peso_liquido: 1.5, peso_bruto: 2.0, ativo: 'S' },
            { codproduto: 2, descricao: 'Produto 2', unidade: 'KG', ncm: '87654321', cest: '7654321', peso_liquido: 5.0, peso_bruto: 5.5, ativo: 'S' },
          ];
        }
        return [];
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    test('getProdutosByCodigos should return produtos for the given codproduto', async () => {
      const produtos = await produtoRepository.getProdutosByCodigos([1, 2]);
      expect(produtos).toHaveLength(2);
      expect(produtos[0].codproduto).toBe(1);
      expect(produtos[1].codproduto).toBe(2);
    });

    test('getAllActiveProdutos should return only active produtos', async () => {
      const produtos = await produtoRepository.getAllActiveProdutos();
      expect(produtos).toHaveLength(2);
      expect(produtos.every(p => p.ativo === 'S')).toBe(true);
    });
  });
});