import Database from 'better-sqlite3';
import { mkdirSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { sqliteConfig } from '../config/database.js';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Gerenciador de conexão SQLite
 * better-sqlite3 é síncrono e não precisa de pool
 */
class SQLiteManager {
  constructor() {
    this.db = null;
    this.path = sqliteConfig.path;
  }

  /**
   * Inicializa conexão e cria diretório se necessário
   */
  init() {
    if (this.db) return this.db;

    // Garante que o diretório existe
    const dbDir = dirname(this.path);
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
      logger.info({ dir: dbDir }, 'Diretório SQLite criado');
    }

    try {
      this.db = new Database(this.path, sqliteConfig.options);

      // Configurações de performance e integridade
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('busy_timeout = 30000');

      logger.info({ path: this.path }, 'SQLite conectado');
      return this.db;
    } catch (error) {
      logger.error({ err: error, path: this.path }, 'Erro ao conectar SQLite');
      throw error;
    }
  }

  /**
   * Retorna instância do banco (inicializa se necessário)
   */
  getDb() {
    if (!this.db) {
      return this.init();
    }
    return this.db;
  }

  /**
   * Executa query SELECT retornando todas as linhas
   */
  all(sql, params = []) {
    const db = this.getDb();
    try {
      return db.prepare(sql).all(params);
    } catch (error) {
      logger.error({ err: error, sql }, 'Erro em query SQLite all');
      throw error;
    }
  }

  /**
   * Executa query SELECT retornando primeira linha
   */
  get(sql, params = []) {
    const db = this.getDb();
    try {
      return db.prepare(sql).get(params);
    } catch (error) {
      logger.error({ err: error, sql }, 'Erro em query SQLite get');
      throw error;
    }
  }

  /**
   * Executa comando (INSERT, UPDATE, DELETE)
   */
  run(sql, params = []) {
    const db = this.getDb();
    try {
      return db.prepare(sql).run(params);
    } catch (error) {
      logger.error({ err: error, sql }, 'Erro em comando SQLite run');
      throw error;
    }
  }

  /**
   * Executa múltiplos comandos em uma transação
   */
  transaction(fn) {
    const db = this.getDb();
    const transaction = db.transaction(fn);
    return transaction;
  }

  /**
   * Executa SQL direto (para PRAGMA, CREATE TABLE, etc)
   */
  exec(sql) {
    const db = this.getDb();
    try {
      return db.exec(sql);
    } catch (error) {
      logger.error({ err: error, sql }, 'Erro em SQLite exec');
      throw error;
    }
  }

  /**
   * Prepara statement para uso repetido (batch inserts)
   */
  prepare(sql) {
    const db = this.getDb();
    return db.prepare(sql);
  }

  /**
   * Fecha conexão
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      logger.info('SQLite desconectado');
    }
  }

  /**
   * Verifica se tabela existe
   */
  tableExists(tableName) {
    const result = this.get(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
      [tableName]
    );
    return !!result;
  }

  /**
   * Obtém info da tabela (colunas)
   */
  getTableInfo(tableName) {
    return this.all(`PRAGMA table_info(${tableName})`);
  }
}

// Singleton
export const sqliteManager = new SQLiteManager();
export default sqliteManager;