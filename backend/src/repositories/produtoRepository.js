import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Repository para operações com Produtos (c000025)
 */
export class ProdutoRepository {
  constructor() {
    this.table = tableNames.produto;
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL
  // ===========================================

  /**
   * Insere/atualiza produtos em lote no SQLite
   */
  insertProdutosBatch(produtos) {
    if (!produtos.length) return { changes: 0 };

    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.table} (
        codproduto, descricao, unidade, ncm, cest,
        peso_liquido, peso_bruto, ativo, usa_balanca
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    return sqliteManager.transaction(() => {
      let alteracoes = 0;
      for (const p of produtos) {
        alteracoes += stmt.run([
          p.codproduto,
          p.descricao,
          p.unidade,
          p.ncm,
          p.cest,
          p.peso_liquido,
          p.peso_bruto,
          p.ativo || 'S',
          p.usa_balanca || '1',
        ]).changes;
      }
      return { changes: alteracoes };
    })();
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER)
  // ===========================================

  /**
   * Busca produtos pelos códigos especificados
   * REGRA: Só baixa produtos com USA_BALANCA IN ('1', '2') (produtos de balança)
   */
  async getProdutosByCodigos(codProdutos) {
    if (!codProdutos.length) return [];

    const placeholders = codProdutos.map(() => '?').join(',');
    const sql = `SELECT * FROM ${this.table} WHERE CODIGO IN (${placeholders}) AND USA_BALANCA IN ('1', '2')`;
    const produtos = await firebirdPool.query(
      sql,
      codProdutos.map((codigo) => String(codigo).padStart(6, '0')),
    );
    return produtos.map((produto) => ({
      codproduto: Number(produto.CODIGO?.toString() ?? produto.codproduto),
      descricao: produto.PRODUTO?.toString() ?? produto.descricao ?? null,
      unidade: produto.UNIDADE?.toString() ?? produto.unidade ?? null,
      ncm: produto.NCM?.toString() ?? produto.ncm ?? null,
      cest: produto.CEST?.toString() ?? produto.cest ?? null,
      peso_liquido: Number(produto.PESO_LIQUIDO ?? produto.peso_liquido ?? 0),
      peso_bruto: Number(produto.PESO ?? produto.peso_bruto ?? 0),
      ativo: produto.SITUACAO?.toString() ?? produto.ativo ?? 'S',
      usa_balanca: produto.USA_BALANCA?.toString() ?? '1',
    }));
  }

  /**
   * Busca todos os produtos ativos
   */
  async getAllActiveProdutos() {
    const sql = `SELECT * FROM ${this.table} WHERE ativo = 'S'`;
    return firebirdPool.query(sql);
  }
}

export const produtoRepository = new ProdutoRepository();
export default produtoRepository;