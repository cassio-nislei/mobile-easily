import fb from 'node-firebird';
import { firebirdConfig } from '../config/database.js';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

/**
 * Pool de conexões Firebird
 * node-firebird usa pool interno
 */
class FirebirdPool {
  constructor() {
    this.config = firebirdConfig;
    this.attached = false;
  }

  /**
   * Obtém uma conexão do pool
   */
  async getConnection() {
    return new Promise((resolve, reject) => {
      fb.attach(this.config, (err, db) => {
        if (err) {
          logger.error({ err, config: { ...this.config, password: '***' } }, 'Erro ao conectar Firebird');
          reject(err);
          return;
        }
        resolve(db);
      });
    });
  }

  /**
   * Executa query com conexão automática
   */
  async query(sql, params = []) {
    const db = await this.getConnection();
    try {
      const result = await new Promise((resolve, reject) => {
        db.query(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      });
      return result;
    } finally {
      db.detach();
    }
  }

  /**
   * Executa query dentro de uma transação existente.
   * Usa transaction.query (não transaction.execute): só query() prepara as
   * linhas como objetos {COLUNA: valor}, o mesmo formato de query(). Com
   * execute(), as linhas vinham como arrays posicionais — o que fazia
   * firebirdCodigo() ler row.CODIGO === undefined e a comparação de
   * snapshots no reconcile tratar qualquer registro existente como conflito.
   */
  async queryInTransaction(transaction, sql, params = []) {
    return new Promise((resolve, reject) => {
      transaction.query(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  /**
   * Executa comando (INSERT, UPDATE, DELETE) com conexão automática
   */
  async execute(sql, params = []) {
    const db = await this.getConnection();
    try {
      const result = await new Promise((resolve, reject) => {
        db.query(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      });
      return result;
    } finally {
      db.detach();
    }
  }

  /**
   * Inicia transação
   */
  async beginTransaction(db) {
    return new Promise((resolve, reject) => {
      db.transaction(fb.ISOLATION_READ_COMMITTED, (err, transaction) => {
        if (err) reject(err);
        else resolve(transaction);
      });
    });
  }

  /**
   * Commit transação
   */
  async commit(transaction) {
    return new Promise((resolve, reject) => {
      transaction.commit((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /**
   * Rollback transação
   */
  async rollback(transaction) {
    return new Promise((resolve, reject) => {
      transaction.rollback((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /**
   * Testa conexão
   */
  async testConnection() {
    try {
      const db = await this.getConnection();
      await new Promise((resolve, reject) => {
        db.query('SELECT 1 FROM RDB$DATABASE', (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
      db.detach();
      return true;
    } catch (error) {
      logger.error({ err: error }, 'Falha no teste de conexão Firebird');
      return false;
    }
  }

  /**
   * Executa stored procedure no Firebird
   * @param {Object} db - Conexão Firebird
   * @param {string} procName - Nome da procedure (ex: 'C000032_INS')
   * @param {Array} params - Array de parâmetros na ordem
   */
  async executeProcedure(db, procName, params) {
    // Monta a chamada EXECUTE PROCEDURE
    const placeholders = params.map(() => '?').join(', ');
    const sql = `EXECUTE PROCEDURE ${procName} (${placeholders})`;

    return new Promise((resolve, reject) => {
      db.query(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }
}

// Singleton
export const firebirdPool = new FirebirdPool();
export default firebirdPool;