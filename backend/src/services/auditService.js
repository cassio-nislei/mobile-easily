import { sqliteManager } from '../database/sqlite.js';
import { tableNames } from '../config/database.js';
import crypto from 'crypto';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Service de Auditoria de Sincronismo
 */
export class AuditService {
  constructor() {
    this.table = tableNames.syncAudit;
  }

  /**
   * Gera ID único para sincronismo
   */
  generateSyncId() {
    return crypto.randomUUID();
  }

  /**
   * Registra início de sincronismo
   */
  logStart(tipo, usuario = 'system') {
    const syncId = this.generateSyncId();
    const inicio = new Date().toISOString();

    sqliteManager.run(
      `INSERT INTO ${this.table} (sync_id, tipo, inicio, usuario) VALUES (?, ?, ?, ?)`,
      [syncId, tipo, inicio, usuario]
    );

    logger.info({ syncId, tipo }, 'Sync iniciado');
    return { syncId, inicio };
  }

  /**
   * Registra fim de sincronismo com sucesso
   */
  logSuccess(syncId, qtdRegistros = 0) {
    const fim = new Date().toISOString();

    sqliteManager.run(
      `UPDATE ${this.table} SET fim = ?, qtd_registros = ? WHERE sync_id = ?`,
      [fim, qtdRegistros, syncId]
    );

    logger.info({ syncId, qtdRegistros }, 'Sync concluído com sucesso');
  }

  /**
   * Registra erro de sincronismo
   */
  logError(syncId, error) {
    const fim = new Date().toISOString();
    const erroMsg = error instanceof Error ? error.message : String(error);

    sqliteManager.run(
      `UPDATE ${this.table} SET fim = ?, erro = ? WHERE sync_id = ?`,
      [fim, erroMsg, syncId]
    );

    logger.error({ syncId, erro: erroMsg }, 'Sync finalizado com erro');
  }

  /**
   * Obtém histórico de sincronismos
   */
  getHistory(limit = 50, offset = 0) {
    return sqliteManager.all(
      `SELECT * FROM ${this.table} ORDER BY inicio DESC, rowid DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    );
  }

  /**
   * Obtém estatísticas de sincronismo
   */
  getStats() {
    const total = sqliteManager.get(`SELECT COUNT(*) as total FROM ${this.table}`);
    const downloads = sqliteManager.get(`SELECT COUNT(*) as total FROM ${this.table} WHERE tipo = 'DOWNLOAD'`);
    const uploads = sqliteManager.get(`SELECT COUNT(*) as total FROM ${this.table} WHERE tipo = 'UPLOAD'`);
    const erros = sqliteManager.get(`SELECT COUNT(*) as total FROM ${this.table} WHERE erro IS NOT NULL`);
    const ultimos = this.getHistory(10);

    return {
      total: total?.total || 0,
      downloads: downloads?.total || 0,
      uploads: uploads?.total || 0,
      erros: erros?.total || 0,
      ultimos,
    };
  }
}

export const auditService = new AuditService();
export default auditService;