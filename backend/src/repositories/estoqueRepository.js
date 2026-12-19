import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames, syncFields } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

const textoFirebird = (valor) => {
  if (valor == null) return null;
  return Buffer.isBuffer(valor) ? valor.toString().trim() : String(valor);
};

const numeroFirebird = (valor) => {
  if (valor == null || valor === '') return null;
  const numero = Number(Buffer.isBuffer(valor) ? valor.toString() : valor);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Repository para operações com Estoque (c000100) e Sequências (c000000)
 * Download (Firebird→SQLite) de estoque: CODPRODUTO → codproduto, ESTOQUE_ATUAL → saldo_atual
 * 
 * REGRA: Só sincroniza estoque de produtos com USA_BALANCA = '1'.
 * O campo USA_BALANCA deve existir na tabela c000025 (produtos) no Firebird.
 */
export class EstoqueRepository {
  constructor() {
    this.tableEstoque = tableNames.estoque;
    this.tableSequencia = tableNames.sequencia;
    this.tableProduto = tableNames.produto;
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL
  // ===========================================

  /**
   * Obtém e incrementa a próxima sequência para C000032_INS
   * Usa UPSERT atômico (INSERT OR IGNORE + UPDATE) para evitar race condition
   * sob concorrência: duas chamadas simultâneas não podem ambas ver changes===0
   * e inserir duplicado, pois a UNIQUE constraint em 'codigo' protege.
   */
  getNextSequencia() {
    return sqliteManager.transaction(() => {
      // 1. Tenta inserir se não existir (idempotente - UNIQUE constraint em codigo)
      sqliteManager.run(`
        INSERT OR IGNORE INTO ${this.tableSequencia} (codigo, tabela, sequencia, unidneg)
        VALUES ('c000032', 'C000032_INS', 1, '000001')
      `);

      // 2. Incrementa e retorna o novo valor atomicamente
      // O UPDATE sempre roda (ou na linha existente, ou na recém-inserida)
      const result = sqliteManager.run(`
        UPDATE ${this.tableSequencia}
        SET sequencia = sequencia + 1
        WHERE codigo = 'c000032'
      `);

      // 3. Lê o valor atualizado (sempre existe agora)
      const row = sqliteManager.get(`
        SELECT sequencia FROM ${this.tableSequencia} WHERE codigo = 'c000032'
      `);
      return row?.sequencia || 1;
    })();
  }

  /**
   * Busca saldo atual do produto no estoque local
   */
  getSaldoProduto(codProduto) {
    return sqliteManager.get(
      `SELECT * FROM ${this.tableEstoque} WHERE codproduto = ?`,
      [codProduto]
    );
  }

  /**
   * Atualiza saldo do produto (decrementa estoque)
   */
  atualizarSaldo(codProduto, qtdeKg) {
    return sqliteManager.run(`
      INSERT INTO ${this.tableEstoque} (codproduto, codfilial, saldo_atual, usa_balanca, updated_at)
      VALUES (?, '000001', ?, '1', datetime('now'))
      ON CONFLICT(codproduto) DO UPDATE SET
        saldo_atual = saldo_atual - ?,
        updated_at = datetime('now')
    `, [codProduto, -qtdeKg, qtdeKg]);
  }

  /**
   * Busca todos os produtos com estoque
   */
  getAllEstoque() {
    return sqliteManager.all(`SELECT * FROM ${this.tableEstoque}`);
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER) - DOWNLOAD
  // ===========================================

  /**
   * Busca todos os registros de estoque do Firebird (c000100) para download.
   * REGRA: Só baixa estoque de produtos com USA_BALANCA = '1' (produtos que usam balança).
   * O campo USA_BALANCA deve existir na tabela c000025 (produtos) no Firebird.
   * @returns {Array} Estoques para download (apenas produtos de balança)
   */
  async getEstoqueParaDownload() {
    try {
      // SQL que junta c000100 (estoque) com c000025 (produtos) para filtrar por USA_BALANCA
      const sql = `
        SELECT e.CODPRODUTO, e.CODFILIAL, e.ESTOQUE_ATUAL, e.DATAMOV
        FROM ${this.tableEstoque} e
        INNER JOIN ${this.tableProduto} p ON e.CODPRODUTO = p.CODIGO
        WHERE p.USA_BALANCA = '1'
      `;
      const rows = await firebirdPool.query(sql);
      logger.debug({ count: rows.length }, 'Estoque de produtos com USA_BALANCA = 1 do Firebird');

      return rows.map((estoque) => ({
        codproduto: textoFirebird(estoque.CODPRODUTO ?? estoque.codproduto),
        // CODFILIAL existe no c000100 do Firebird; quando vier nulo assume a filial padrão
        codfilial: textoFirebird(estoque.CODFILIAL ?? estoque.codfilial) || '000001',
        // saldo_atual vem de ESTOQUE_ATUAL (c000100)
        saldo_atual: numeroFirebird(estoque.ESTOQUE_ATUAL ?? estoque.estoque_atual ?? 0) || 0,
        updated_at: textoFirebird(estoque.DATAMOV ?? estoque.ULTIMAALT ?? estoque.datamov),
      }));
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar estoque para download');
      return [];
    }
  }

  /**
   * Insere/atualiza estoque em lote no SQLite (upsert por codproduto).
   * saldo_reservado e saldo_disponivel são calculados a partir de saldo_atual.
   *
   * Após a inserção, remove as linhas locais que não vieram no lote (produtos
   * que saíram do filtro USA_BALANCA = '1' ou que não existem mais no ERP),
   * para que o SQLite local seja o espelho fiel do Firebird.
   *
   * @param {Array} estoques
   */
  insertEstoqueBatch(estoques) {
    if (!estoques.length) return { changes: 0 };

    try {
      const stmt = sqliteManager.prepare(`
        INSERT OR REPLACE INTO ${this.tableEstoque}
        (codproduto, codfilial, saldo_atual, saldo_reservado, saldo_disponivel, usa_balanca, updated_at)
        VALUES (?, ?, ?, ?, ?, '1', datetime('now'))
      `);

      logger.debug({ count: estoques.length, sample: estoques.slice(0, 3) }, 'Inserindo estoque em lote no SQLite');

      const tx = sqliteManager.transaction((estoquesList) => {
        let alteracoes = 0;
        for (const e of estoquesList) {
          alteracoes += stmt.run([
            e.codproduto,
            e.codfilial ?? '000001',
            e.saldo_atual,
            e.saldo_atual,
            e.saldo_atual,
          ]).changes;
        }
        // Mesma transação: o espelho local passa a refletir exatamente o lote baixado
        const removidos = this.removerEstoqueObsoleto(estoquesList);
        return { changes: alteracoes, removidos: removidos.changes };
      });
      const result = tx(estoques);

      logger.debug(
        { count: estoques.length, changes: result.changes, removidos: result.removidos },
        'Estoque inserido em lote no SQLite'
      );
      return result;
    } catch (error) {
      logger.error({ err: error }, 'Erro ao inserir estoque em lote');
      return { changes: 0 };
    }
  }

  /**
   * Remove do SQLite local as linhas de estoque que não vieram no último download.
   * Só roda com lote não vazio: um erro no Firebird devolve [] e, nesse caso,
   * nada deve ser apagado localmente.
   * @param {Array} estoques
   */
  removerEstoqueObsoleto(estoques) {
    if (!estoques || estoques.length === 0) return { changes: 0 };

    try {
      const codigos = [...new Set(
        estoques
          .map((e) => Number.parseInt(e.codproduto, 10))
          .filter((codigo) => Number.isFinite(codigo))
      )];

      if (codigos.length === 0) return { changes: 0 };

      const placeholders = codigos.map(() => '?').join(', ');
      const removidos = sqliteManager.run(
        `DELETE FROM ${this.tableEstoque} WHERE codproduto NOT IN (${placeholders})`,
        codigos
      );

      logger.info(
        { removidos: removidos.changes, recebidos: codigos.length },
        'Linhas obsoletas de estoque removidas do SQLite local'
      );
      return removidos;
    } catch (error) {
      logger.error({ err: error }, 'Erro ao remover linhas obsoletas de estoque');
      return { changes: 0 };
    }
  }
}

export const estoqueRepository = new EstoqueRepository();
export default estoqueRepository;