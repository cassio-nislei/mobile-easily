import { Mutex } from 'async-mutex';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Controller principal de sincronismo
 * Full Sync = Download (pedidos, itens, clientes, produtos) + Upload (embarque, caixa, desossa, miudos)
 * Embarque/Desossa/Miudos são UPLOAD ONLY (mobile → Firebird)
 */
export class SyncController {
  constructor() {
    this.downloadLock = new Mutex();
    this.uploadLock = new Mutex();
    this.fullSyncLock = new Mutex();
    // Lazy import to avoid ESM module initialization order issues
    this._services = null;
  }

  async _getServices() {
    if (!this._services) {
      const [downloadModule, uploadModule, auditModule, desossaMiudosUploadModule] = await Promise.all([
        import('./downloadService.js'),
        import('./uploadService.js'),
        import('./auditService.js'),
        import('./desossaMiudosUploadService.js'),
      ]);
      this._services = {
        downloadService: downloadModule.downloadService,
        uploadService: uploadModule.uploadService,
        desossaMiudosUploadService: desossaMiudosUploadModule.desossaMiudosUploadService,
        auditService: auditModule.auditService,
      };
    }
    return this._services;
  }

  /**
   * Executa download de dados cadastrais (pedidos, itens, clientes, produtos)
   * NÃO baixa embarque/desossa/miudos (esses são upload-only)
   */
  async executeDownload() {
    const release = await this.downloadLock.acquire();
    try {
      logger.info('Iniciando download de dados cadastrais (lock adquirido)');
      const { downloadService } = await this._getServices();
      return await downloadService.downloadData();
    } finally {
      release();
      logger.debug('Download lock liberado');
    }
  }

  /**
   * Executa upload completo (manual ou automático)
   * Inclui: embarque/embarquecx + desossa/miudos
   */
  async executeUpload() {
    const release = await this.uploadLock.acquire();
    try {
      logger.info('Iniciando upload (lock adquirido)');
      const { uploadService, desossaMiudosUploadService } = await this._getServices();

      // 1. Upload de embarques e caixas
      const embarqueResult = await uploadService.uploadData();

      // 2. Upload de desossa e miudos
      const desossaMiudosResult = await desossaMiudosUploadService.uploadDesossaMiudos();

      return {
        success: embarqueResult.success && desossaMiudosResult.success,
        embarque: embarqueResult,
        desossaMiudos: desossaMiudosResult,
        message: 'Upload completo finalizado',
      };
    } finally {
      release();
      logger.debug('Upload lock liberado');
    }
  }

  /**
   * Executa sincronismo completo: download (cadastrais) + upload (movimentação)
   * Adquire os três locks para não correr em paralelo com operações individuais.
   * Implementa padrão Saga para compensação: se upload falhar após download,
   * tenta reverter as marcações de sincronismo no Firebird (DT_SINC_ENV).
   */
  async executeFullSync() {
    const releaseFull = await this.fullSyncLock.acquire();
    let releaseDownload = null;
    let releaseUpload = null;

    // Para compensação: guarda numpedidos baixados
    let downloadedNumPedidos = [];

    try {
      logger.info('Iniciando sincronismo completo (locks adquiridos)');

      // fullSync precisa excluir os mesmos recursos que operações individuais
      releaseDownload = await this.downloadLock.acquire();
      releaseUpload = await this.uploadLock.acquire();

      // ===========================================
      // PASSO 1: DOWNLOAD (pedidos, itens, clientes, produtos)
      // ===========================================
      const { downloadService } = await this._getServices();
      const downloadResult = await downloadService.downloadData();

      // Captura numpedidos para possível compensação
      if (downloadResult.success) {
        downloadedNumPedidos = downloadResult.pedidosDetalhes?.numpedidos || [];
      }

      // ===========================================
      // PASSO 2: UPLOAD (embarque, caixa, desossa, miudos)
      // ===========================================
      const { uploadService, desossaMiudosUploadService } = await this._getServices();
      const embarqueResult = await uploadService.uploadData();
      const desossaMiudosResult = await desossaMiudosUploadService.uploadDesossaMiudos();

      const uploadResult = {
        success: embarqueResult.success && desossaMiudosResult.success,
        embarque: embarqueResult,
        desossaMiudos: desossaMiudosResult,
        message: 'Upload completo finalizado',
      };

      // ===========================================
      // SUCESSO TOTAL
      // ===========================================
      if (uploadResult.success) {
        return {
          success: true,
          download: downloadResult,
          upload: uploadResult,
          message: 'Sincronismo completo finalizado com sucesso',
        };
      }

      // ===========================================
      // FALHA NO UPLOAD - COMPENSAÇÃO (SAGA)
      // ===========================================
      logger.warn({
        syncId: downloadResult.syncId,
        downloadSuccess: downloadResult.success,
        uploadSuccess: uploadResult.success,
      }, 'Upload falhou após download - iniciando compensação (Saga)');

      const compensationResult = await this._compensateDownload(downloadedNumPedidos);

      return {
        success: false,
        download: downloadResult,
        upload: uploadResult,
        compensation: compensationResult,
        message: 'Upload falhou - compensação executada para permitir re-download',
      };

    } catch (error) {
      // Erro inesperado durante full sync - tentar compensar o que foi baixado
      logger.error({ err: error }, 'Erro no full sync - tentando compensação de emergência');

      const compensationResult = await this._compensateDownload(downloadedNumPedidos);

      return {
        success: false,
        download: { success: false, error: error.message },
        upload: { success: false, error: error.message },
        compensation: compensationResult,
        message: 'Erro crítico no sincronismo - compensação de emergência executada',
      };
    } finally {
      if (releaseUpload) releaseUpload();
      if (releaseDownload) releaseDownload();
      releaseFull();
      logger.debug('Full sync locks liberados');
    }
  }

  /**
   * Compensação (Saga): Reverte marcações de sincronismo no Firebird
   * para que os pedidos possam ser baixados novamente no próximo ciclo.
   *
   * @param {Array} numPedidos - Lista de numpedido baixados
   * @returns {Object} Resultado da compensação
   */
  async _compensateDownload(numPedidos) {
    const results = {
      pedidosRevertidos: 0,
      errors: [],
    };

    const { firebirdPool } = await import('../database/firebird.js');
    const { tableNames } = await import('../config/database.js');

    let db = null;
    let transaction = null;

    try {
      db = await firebirdPool.getConnection();
      transaction = await firebirdPool.beginTransaction(db);

      // Reverter pedidos (c000056): DT_SINC_ENV = NULL, STATUS = '0'
      if (numPedidos.length > 0) {
        const placeholders = numPedidos.map(() => '?').join(',');
        await firebirdPool.queryInTransaction(transaction, `
          UPDATE ${tableNames.pedido}
          SET DT_SINC_ENV = NULL, STATUS = '0'
          WHERE CODIGO IN (${placeholders})
        `, numPedidos.map((numero) => String(numero).padStart(6, '0')));
        results.pedidosRevertidos = numPedidos.length;
        logger.info({ count: numPedidos.length }, 'Compensação: pedidos revertidos (DT_SINC_ENV=NULL, STATUS=0)');
      }

      await firebirdPool.commit(transaction);
      logger.info(results, 'Compensação (Saga) concluída com sucesso');

    } catch (error) {
      if (transaction) {
        try { await firebirdPool.rollback(transaction); } catch { }
      }
      results.errors.push(error.message);
      logger.error({ err: error, results }, 'Erro na compensação (Saga)');
    } finally {
      if (db?.detach) db.detach();
    }

    return results;
  }

  /**
   * Verifica status de conectividade
   */
  async checkHealth() {
    const { downloadService, uploadService } = await this._getServices();
    const [fbDownload, fbUpload] = await Promise.all([
      downloadService.testConnection(),
      uploadService.testConnection(),
    ]);

    return {
      firebird: fbDownload && fbUpload,
      sqlite: true,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Obtém estatísticas de auditoria
   */
  async getAuditStats() {
    const { auditService } = await this._getServices();
    return auditService.getStats();
  }

  /**
   * Obtém histórico de sincronismos
   */
  async getAuditHistory(limit = 50, offset = 0) {
    const { auditService } = await this._getServices();
    return auditService.getHistory(limit, offset);
  }
}

export const syncController = new SyncController();
export default syncController;