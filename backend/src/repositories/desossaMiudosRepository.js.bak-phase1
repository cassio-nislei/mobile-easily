import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Converte valores do Firebird para formato SQLite.
 */
const valorSqlite = (valor) => {
  if (valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString();
  return valor;
};

/**
 * Repository para operações com DESOSSA e MIUDOS.
 *
 * Tabelas de controle de operações de desossa e miudos do frigorífico.
 * Espelho local (SQLite) dos respectivos tables do Firebird server.
 * Ambas compartilham a mesma estrutura de colunas, exceto MIUDOS que
 * possui CODCONTRATO adicional.
 */
export class DesossaMiudosRepository {
  constructor() {
    this.tableDesossa = tableNames.desossa;
    this.tableMiudos = tableNames.miudos;
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL - BATCH INSERTS
  // ===========================================

  /**
   * Insere/atualiza lancamentos de desossa em lote no SQLite.
   * Usa INSERT OR REPLACE pela PK (CODIGO) para idempotência.
   */
  insertDesossaBatch(lancamentos) {
    if (!lancamentos.length) return { changes: 0 };

    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.tableDesossa} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CONCILIADO, UNITARIO, VALOR, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    return sqliteManager.transaction(() => {
      let alteracoes = 0;
      for (const raw of lancamentos) {
        const l = Object.fromEntries(
          Object.entries(raw).map(([campo, valor]) => [campo, valorSqlite(valor)]),
        );
        // Valores fixos para desossa/miudos:
        // TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='D', TIPO=1,
        // MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
        alteracoes += stmt.run([
          l.CODIGO,
          l.DATAATUAL,
          l.DATAEMISSAO,
          l.CODIGOPRODUTO,
          1, // TURNO fixo
          l.QTDEPC,
          l.QTDEKG,
          1, // QTDECX fixo
          'M', // LANCAMENTO fixo
          l.HORA,
          l.GTINFRIGO,
          l.USUARIO,
          'D', // STATUS fixo
          1, // TIPO fixo
          l.COD_PRODUTO,
          '1', // MARCA fixo
          l.LOTE ?? '0',
          l.ESTOQUE,
          l.DATAALTEROU,
          l.HORAALTEROU,
          l.QTDEKG_ANT,
          l.CONCILIADO ?? 0,
          0, // UNITARIO fixo
          0, // VALOR fixo
          '000001', // UNIDNEG fixo
        ]).changes;
      }
      return { changes: alteracoes };
    })();
  }

  /**
   * Insere/atualiza lancamentos de miudos em lote no SQLite.
   * Usa INSERT OR REPLACE pela PK (CODIGO) para idempotência.
   */
  insertMiudosBatch(lancamentos) {
    if (!lancamentos.length) return { changes: 0 };

    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.tableMiudos} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CODCONTRATO, UNITARIO, VALOR, CONCILIADO, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    return sqliteManager.transaction(() => {
      let alteracoes = 0;
      for (const raw of lancamentos) {
        const l = Object.fromEntries(
          Object.entries(raw).map(([campo, valor]) => [campo, valorSqlite(valor)]),
        );
        // Valores fixos para desossa/miudos:
        // TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='D', TIPO=1,
        // MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
        alteracoes += stmt.run([
          l.CODIGO,
          l.DATAATUAL,
          l.DATAEMISSAO,
          l.CODIGOPRODUTO,
          1, // TURNO fixo
          l.QTDEPC,
          l.QTDEKG,
          1, // QTDECX fixo
          'M', // LANCAMENTO fixo
          l.HORA,
          l.GTINFRIGO,
          l.USUARIO,
          'D', // STATUS fixo
          1, // TIPO fixo
          l.COD_PRODUTO,
          '1', // MARCA fixo
          l.LOTE ?? '0',
          l.ESTOQUE,
          l.DATAALTEROU,
          l.HORAALTEROU,
          l.QTDEKG_ANT,
          l.CODCONTRATO,
          0, // UNITARIO fixo
          0, // VALOR fixo
          l.CONCILIADO ?? 0,
          '000001', // UNIDNEG fixo
        ]).changes;
      }
      return { changes: alteracoes };
    })();
  }

  /**
   * Obtém CODIGOs já existentes no SQLite local (para deduplicação no download).
   */
  getLocalCodigos(tableName) {
    const table = tableName === 'miudos' ? this.tableMiudos : this.tableDesossa;
    return new Set(
      sqliteManager
        .all(`SELECT CODIGO FROM ${table} WHERE CODIGO IS NOT NULL`)
        .map((row) => String(row.CODIGO)),
    );
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL
  // ===========================================

  /**
   * Lista lancamentos de desossa com paginacao e filtros.
   */
  listDesossa({ page = 1, limit = 100, codigoproduto, status, marca, dtinicio, dtfim, order_by = 'CODIGO', order_dir = 'DESC' } = {}) {
    return this.listTable(this.tableDesossa, {
      page, limit, codigoproduto, status, marca, dtinicio, dtfim, order_by, order_dir,
    });
  }

  /**
   * Lista lancamentos de miudos com paginacao e filtros.
   */
  listMiudos({ page = 1, limit = 100, codigoproduto, status, marca, dtinicio, dtfim, order_by = 'CODIGO', order_dir = 'DESC' } = {}) {
    return this.listTable(this.tableMiudos, {
      page, limit, codigoproduto, status, marca, dtinicio, dtfim, order_by, order_dir,
    });
  }

  /**
   * Busca um lancamento de desossa pelo CODIGO.
   */
  getDesossaByCodigo(codigo) {
    return sqliteManager.get(
      `SELECT * FROM ${this.tableDesossa} WHERE CODIGO = ?`,
      [codigo]
    );
  }

  /**
   * Busca um lancamento de miudos pelo CODIGO.
   */
  getMiudosByCodigo(codigo) {
    return sqliteManager.get(
      `SELECT * FROM ${this.tableMiudos} WHERE CODIGO = ?`,
      [codigo]
    );
  }

  /**
   * Conta lancamentos por status (para dashboard/filter).
   */
  countByStatus(table) {
    return sqliteManager.all(
      `SELECT STATUS, COUNT(*) as total FROM ${table} GROUP BY STATUS`
    );
  }

  /**
   * Comum de listagem paginada com filtros.
   */
  listTable(table, { page = 1, limit = 100, codigoproduto, status, marca, dtinicio, dtfim, order_by = 'CODIGO', order_dir = 'DESC' } = {}) {
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const pageSize = Math.min(parseInt(limit), 500);

    const allowedOrderBy = ['CODIGO', 'DATAEMISSAO', 'DATAATUAL', 'CODIGOPRODUTO'];
    const safeOrderBy = allowedOrderBy.includes(order_by) ? order_by : 'CODIGO';
    const safeOrderDir = order_dir.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    let where = 'WHERE 1=1';
    const params = [];

    if (codigoproduto) {
      where += ' AND CODIGOPRODUTO = ?';
      params.push(String(codigoproduto));
    }

    if (status) {
      where += ' AND STATUS = ?';
      params.push(String(status));
    }

    if (marca) {
      where += ' AND MARCA = ?';
      params.push(String(marca));
    }

    if (dtinicio) {
      where += ' AND DATAEMISSAO >= ?';
      params.push(dtinicio);
    }

    if (dtfim) {
      where += ' AND DATAEMISSAO <= ?';
      params.push(dtfim);
    }

    const totalResult = sqliteManager.get(
      `SELECT COUNT(*) as count FROM ${table} ${where}`,
      params
    );
    const total = totalResult?.count || 0;

    const rows = sqliteManager.all(
      `SELECT * FROM ${table} ${where} ORDER BY ${safeOrderBy} ${safeOrderDir} LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return {
      data: rows,
      pagination: {
        page: parseInt(page),
        limit: pageSize,
        total,
        pages: Math.ceil(total / pageSize),
      },
    };
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL - CRIAÇÃO POR MOBILE
  // ===========================================

  /**
   * Insere um novo lançamento de desossa no SQLite local (criado pelo mobile).
   * O registro fica com STATUS 'N' (pendente) para sincronismo posterior.
   * Valores fixos aplicados: TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='N',
   * TIPO=1, MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  insertDesossaLocal(lancamento) {
    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.tableDesossa} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CONCILIADO, UNITARIO, VALOR, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const codigo = lancamento.CODIGO || Date.now();
    stmt.run([
      codigo,
      lancamento.DATAATUAL || null,
      lancamento.DATAEMISSAO || null,
      lancamento.CODIGOPRODUTO || null,
      1, // TURNO fixo
      lancamento.QTDEPC || 0,
      lancamento.QTDEKG || 0,
      1, // QTDECX fixo
      'M', // LANCAMENTO fixo
      lancamento.HORA || null,
      lancamento.GTINFRIGO || null,
      lancamento.USUARIO || null,
      'N', // STATUS pendente (sincronizar)
      1, // TIPO fixo
      lancamento.COD_PRODUTO || null,
      '1', // MARCA fixo
      lancamento.LOTE ?? '0',
      lancamento.ESTOQUE || 0,
      lancamento.DATAALTEROU || null,
      lancamento.HORAALTEROU || null,
      lancamento.QTDEKG_ANT || 0,
      lancamento.CONCILIADO ?? 0,
      0, // UNITARIO fixo
      0, // VALOR fixo
      '000001', // UNIDNEG fixo
    ]);

    return { codigo, status: 'N', message: 'Desossa criada com sucesso' };
  }

  /**
   * Insere um novo lançamento de miudos no SQLite local (criado pelo mobile).
   * O registro fica com STATUS 'N' (pendente) para sincronismo posterior.
   * Valores fixos aplicados: TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='N',
   * TIPO=1, MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  insertMiudosLocal(lancamento) {
    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.tableMiudos} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CODCONTRATO, UNITARIO, VALOR, CONCILIADO, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const codigo = lancamento.CODIGO || Date.now();
    stmt.run([
      codigo,
      lancamento.DATAATUAL || null,
      lancamento.DATAEMISSAO || null,
      lancamento.CODIGOPRODUTO || null,
      1, // TURNO fixo
      lancamento.QTDEPC || 0,
      lancamento.QTDEKG || 0,
      1, // QTDECX fixo
      'M', // LANCAMENTO fixo
      lancamento.HORA || null,
      lancamento.GTINFRIGO || null,
      lancamento.USUARIO || null,
      'N', // STATUS pendente (sincronizar)
      1, // TIPO fixo
      lancamento.COD_PRODUTO || null,
      '1', // MARCA fixo
      lancamento.LOTE ?? '0',
      lancamento.ESTOQUE || 0,
      lancamento.DATAALTEROU || null,
      lancamento.HORAALTEROU || null,
      lancamento.QTDEKG_ANT || 0,
      lancamento.CODCONTRATO || null,
      0, // UNITARIO fixo
      0, // VALOR fixo
      lancamento.CONCILIADO ?? 0,
      '000001', // UNIDNEG fixo
    ]);

    return { codigo, status: 'N', message: 'Miudos criado com sucesso' };
  }

  /**
   * Retorna lançamentos de desossa com STATUS 'N' (pendentes de sincronismo).
   */
  getDesossaPendentes() {
    return sqliteManager.all(
      `SELECT * FROM ${this.tableDesossa} WHERE STATUS = 'N' ORDER BY CODIGO DESC`
    );
  }

  /**
   * Retorna lançamentos de miudos com STATUS 'N' (pendentes de sincronismo).
   */
  getMiudosPendentes() {
    return sqliteManager.all(
      `SELECT * FROM ${this.tableMiudos} WHERE STATUS = 'N' ORDER BY CODIGO DESC`
    );
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER)
  // ===========================================

  /**
   * Busca lancamentos de desossa do Firebird para download.
   */
  async getDesossaForDownload() {
    const sql = `SELECT * FROM ${this.tableDesossa}`;
    return firebirdPool.query(sql);
  }

  /**
   * Busca lancamentos de miudos do Firebird para download.
   */
  async getMiudosForDownload() {
    const sql = `SELECT * FROM ${this.tableMiudos}`;
    return firebirdPool.query(sql);
  }

  /**
   * Verifica conectividade Firebird.
   */
  async testFirebirdConnection() {
    return firebirdPool.testConnection();
  }

  // ===========================================
  /**
   * Atualiza STATUS de desossa para 'S' (sincronizado)
   */
  updateDesossaStatusSincronizado(codigos) {
    if (!codigos.length) return { changes: 0 };

    const placeholders = codigos.map(() => '?').join(',');
    return sqliteManager.run(
      `UPDATE ${this.tableDesossa} SET STATUS = 'S', dt_sinc_rec = datetime('now')
       WHERE CODIGO IN (${placeholders})`,
      codigos
    );
  }

  /**
   * Atualiza STATUS de miudos para 'S' (sincronizado)
   */
  updateMiudosStatusSincronizado(codigos) {
    if (!codigos.length) return { changes: 0 };

    const placeholders = codigos.map(() => '?').join(',');
    return sqliteManager.run(
      `UPDATE ${this.tableMiudos} SET STATUS = 'S', dt_sinc_rec = datetime('now')
       WHERE CODIGO IN (${placeholders})`,
      codigos
    );
  }

  /**
   * Insere desossa no Firebird dentro de transação.
   * Mapeia colunas SQLite -> Firebird com valores fixos obrigatórios:
   * TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='D', TIPO=1,
   * MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  async insertDesossaFirebird(transaction, lancamento) {
    const sql = `
      INSERT INTO DESOSSA (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CONCILIADO, UNITARIO, VALOR, UNIDNEG
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `;

    await firebirdPool.queryInTransaction(transaction, sql, [
      lancamento.CODIGO || null,              // CODIGO
      lancamento.DATAATUAL || null,           // DATAATUAL
      lancamento.DATAEMISSAO || null,         // DATAEMISSAO
      lancamento.CODIGOPRODUTO || null,       // CODIGOPRODUTO
      1,                                      // TURNO fixo = 1
      lancamento.QTDEPC || 0,                 // QTDEPC
      lancamento.QTDEKG || 0,                 // QTDEKG
      1,                                      // QTDECX fixo = 1
      'M',                                    // LANCAMENTO fixo = 'M'
      lancamento.HORA || null,                // HORA
      lancamento.GTINFRIGO || null,           // GTINFRIGO
      lancamento.USUARIO || null,             // USUARIO
      'D',                                    // STATUS fixo = 'D'
      1,                                      // TIPO fixo = 1
      lancamento.COD_PRODUTO || null,         // COD_PRODUTO
      '1',                                    // MARCA fixo = '1'
      lancamento.LOTE || '0',                 // LOTE
      lancamento.ESTOQUE || null,             // ESTOQUE
      lancamento.DATAALTEROU || null,         // DATAALTEROU
      lancamento.HORAALTEROU || null,         // HORAALTEROU
      lancamento.QTDEKG_ANT || null,          // QTDEKG_ANT
      lancamento.CONCILIADO || 0,             // CONCILIADO
      0,                                      // UNITARIO fixo = 0
      0,                                      // VALOR fixo = 0
      '000001',                               // UNIDNEG fixo = '000001'
    ]);
  }

  /**
   * Insere miudos no Firebird dentro de transação.
   * Mesma estrutura de desossa + CODCONTRATO.
   * Valores fixos: TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='D', TIPO=1,
   * MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  async insertMiudosFirebird(transaction, lancamento) {
    const sql = `
      INSERT INTO MIUDOS (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CODCONTRATO, UNITARIO, VALOR, CONCILIADO, UNIDNEG
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `;

    await firebirdPool.queryInTransaction(transaction, sql, [
      lancamento.CODIGO || null,              // CODIGO
      lancamento.DATAATUAL || null,           // DATAATUAL
      lancamento.DATAEMISSAO || null,         // DATAEMISSAO
      lancamento.CODIGOPRODUTO || null,       // CODIGOPRODUTO
      1,                                      // TURNO fixo = 1
      lancamento.QTDEPC || 0,                 // QTDEPC
      lancamento.QTDEKG || 0,                 // QTDEKG
      1,                                      // QTDECX fixo = 1
      'M',                                    // LANCAMENTO fixo = 'M'
      lancamento.HORA || null,                // HORA
      lancamento.GTINFRIGO || null,           // GTINFRIGO
      lancamento.USUARIO || null,             // USUARIO
      'D',                                    // STATUS fixo = 'D'
      1,                                      // TIPO fixo = 1
      lancamento.COD_PRODUTO || null,         // COD_PRODUTO
      '1',                                    // MARCA fixo = '1'
      lancamento.LOTE || '0',                 // LOTE
      lancamento.ESTOQUE || null,             // ESTOQUE
      lancamento.DATAALTEROU || null,         // DATAALTEROU
      lancamento.HORAALTEROU || null,         // HORAALTEROU
      lancamento.QTDEKG_ANT || null,          // QTDEKG_ANT
      lancamento.CODCONTRATO || null,         // CODCONTRATO (específico miudos)
      0,                                      // UNITARIO fixo = 0
      0,                                      // VALOR fixo = 0
      lancamento.CONCILIADO || 0,             // CONCILIADO
      '000001',                               // UNIDNEG fixo = '000001'
    ]);
  }

  /**
   * Insere desossa localmente com STATUS = 'N' (criado pelo mobile).
   * Aplica valores fixos obrigatórios: TURNO=1, QTDECX=1, LANCAMENTO='M',
   * STATUS='N', TIPO=1, MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  insertDesossaLocal(lancamento) {
    const stmt = sqliteManager.prepare(`
      INSERT INTO ${this.tableDesossa} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CONCILIADO, UNITARIO, VALOR, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'N', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const codigo = lancamento.CODIGO || Date.now();
    const result = stmt.run([
      codigo,
      lancamento.DATAATUAL || null,
      lancamento.DATAEMISSAO || null,
      lancamento.CODIGOPRODUTO || null,
      1,               // TURNO fixo = 1
      lancamento.QTDEPC || 0,
      lancamento.QTDEKG || 0,
      1,               // QTDECX fixo = 1
      'M',             // LANCAMENTO fixo = 'M'
      lancamento.HORA || null,
      lancamento.GTINFRIGO || null,
      lancamento.USUARIO || null,
      1,               // TIPO fixo = 1
      lancamento.COD_PRODUTO || null,
      '1',             // MARCA fixo = '1'
      lancamento.LOTE || '0',
      lancamento.ESTOQUE || null,
      lancamento.DATAALTEROU || null,
      lancamento.HORAALTEROU || null,
      lancamento.QTDEKG_ANT || null,
      lancamento.CONCILIADO || 0,
      0,               // UNITARIO fixo = 0
      0,               // VALOR fixo = 0
      '000001',        // UNIDNEG fixo = '000001'
    ]);

    return { CODIGO: result.lastInsertRowid || codigo, STATUS: 'N' };
  }

  /**
   * Insere miudos localmente com STATUS = 'N' (criado pelo mobile).
   * Aplica valores fixos obrigatórios: TURNO=1, QTDECX=1, LANCAMENTO='M',
   * STATUS='N', TIPO=1, MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
   */
  insertMiudosLocal(lancamento) {
    const stmt = sqliteManager.prepare(`
      INSERT INTO ${this.tableMiudos} (
        CODIGO, DATAATUAL, DATAEMISSAO, CODIGOPRODUTO, TURNO,
        QTDEPC, QTDEKG, QTDECX, LANCAMENTO, HORA,
        GTINFRIGO, USUARIO, STATUS, TIPO, COD_PRODUTO,
        MARCA, LOTE, ESTOQUE, DATAALTEROU, HORAALTEROU,
        QTDEKG_ANT, CODCONTRATO, UNITARIO, VALOR, CONCILIADO, UNIDNEG
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'N', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const codigo = lancamento.CODIGO || Date.now();
    const result = stmt.run([
      codigo,
      lancamento.DATAATUAL || null,
      lancamento.DATAEMISSAO || null,
      lancamento.CODIGOPRODUTO || null,
      1,               // TURNO fixo = 1
      lancamento.QTDEPC || 0,
      lancamento.QTDEKG || 0,
      1,               // QTDECX fixo = 1
      'M',             // LANCAMENTO fixo = 'M'
      lancamento.HORA || null,
      lancamento.GTINFRIGO || null,
      lancamento.USUARIO || null,
      1,               // TIPO fixo = 1
      lancamento.COD_PRODUTO || null,
      '1',             // MARCA fixo = '1'
      lancamento.LOTE || '0',
      lancamento.ESTOQUE || null,
      lancamento.DATAALTEROU || null,
      lancamento.HORAALTEROU || null,
      lancamento.QTDEKG_ANT || null,
      lancamento.CODCONTRATO || null,
      0,               // UNITARIO fixo = 0
      0,               // VALOR fixo = 0
      lancamento.CONCILIADO || 0,
      '000001',        // UNIDNEG fixo = '000001'
    ]);

    return { CODIGO: result.lastInsertRowid || codigo, STATUS: 'N' };
  }

}

export const desossaMiudosRepository = new DesossaMiudosRepository();
export default desossaMiudosRepository;