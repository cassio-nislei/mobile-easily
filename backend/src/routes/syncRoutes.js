import { syncController } from '../services/syncController.js';
import { autoSyncService } from '../services/autoSyncService.js';
import { validate, auditQuerySchema } from '../middleware/validation.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Rotas de Sincronismo
 * POST /sync/download - Baixar dados (Firebird -> SQLite)
 * POST /sync/upload - Enviar dados (SQLite -> Firebird)
 * POST /sync/full - Sincronismo completo (download + upload)
 * GET /sync/status - Status do auto-sync
 * POST /sync/auto/start - Iniciar auto-sync
 * POST /sync/auto/stop - Parar auto-sync
 * POST /sync/auto/run - Executar sync manual
 * GET /sync/audit - Histórico de auditoria
 * GET /sync/audit/stats - Estatísticas de auditoria
 */
export async function syncRoutes(app) {
  // ===========================================
  // DOWNLOAD - Baixar dados do servidor
  // ===========================================
  app.post('/sync/download', {
    schema: {
      tags: ['Sync'],
      summary: 'Baixar dados do Firebird para SQLite local',
      description: 'Executa download completo: c000056 (pedidos) → c000057 (itens) → c000007 (clientes) → c000025 (produtos).\n\n' +
        '**Regras:**\n' +
        '- Itens (c000057) SÓ baixados se pedido pai (c000056) foi baixado\n' +
        '- Clientes/Produtos SÓ baixados se referenciados nos dados\n' +
        '- DT_SINC_REC preenchido localmente ao receber\n' +
        '- Delta sync via DT_SINC_ENV (server) vs DT_SINC_REC (local)\n' +
        '- Somente pedidos com STATUS = \'0\' (pendente) e AUTORIZADO = \'1\'; ao enviar pelo app o pedido e gravado com STATUS = \'1\' no Firebird e nao volta ao app',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'DownloadResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      logger.info('Requisição de download recebida');
      const result = await syncController.executeDownload();
      reply.send(result);
    } catch (error) {
      logger.error({ err: error }, 'Erro no endpoint download');
      throw error;
    }
  });

  // ===========================================
  // UPLOAD - Enviar dados para o servidor
  // ===========================================
  app.post('/sync/upload', {
    schema: {
      tags: ['Sync'],
      summary: 'Enviar embarques, caixas, desossa e miudos do SQLite para Firebird',
      description: 'Executa upload atômico em duas transações: (1) embarque → embarquecx, (2) desossa → miudos.\n\n' +
        '**Regras:**\n' +
        '- Só envia se há embarques/caixas OU desossa/miudos com status = \'N\'\n' +
        '- Transação atômica no Firebird por grupo (embarque+caixas, desossa+miudos)\n' +
        '- DT_SINC_REC preenchido no Firebird ao receber\n' +
        '- Status local N → S SOMENTE após commit bem-sucedido\n' +
        '- Valores fixos no Firebird: TURNO=1, QTDECX=1, LANCAMENTO=M, STATUS=D, TIPO=1, MARCA=1, UNITARIO=0, VALOR=0, UNIDNEG=000001',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'UploadResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      logger.info('Requisição de upload recebida');
      const result = await syncController.executeUpload();
      reply.send(result);
    } catch (error) {
      logger.error({ err: error }, 'Erro no endpoint upload');
      throw error;
    }
  });

  // ===========================================
  // FULL SYNC - Download + Upload
  // ===========================================
  app.post('/sync/full', {
    schema: {
      tags: ['Sync'],
      summary: 'Sincronismo completo (Download + Upload)',
      description: 'Executa download seguido de upload em sequência com lock único.',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'FullSyncResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      logger.info('Requisição de full sync recebida');
      const result = await syncController.executeFullSync();
      reply.send(result);
    } catch (error) {
      logger.error({ err: error }, 'Erro no endpoint full sync');
      throw error;
    }
  });

  // ===========================================
  // AUTO-SYNC STATUS
  // ===========================================
  app.get('/sync/auto/status', {
    schema: {
      tags: ['Auto-Sync'],
      summary: 'Status do sincronismo automático',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AutoSyncStatus#' },
      },
    },
  }, async (request, reply) => {
    const status = autoSyncService.getStatus();
    reply.send({ success: true, ...status });
  });

  // ===========================================
  // INICIAR AUTO-SYNC
  // ===========================================
  app.post('/sync/auto/start', {
    schema: {
      tags: ['Auto-Sync'],
      summary: 'Iniciar agendamento automático de sync',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AutoSyncStatus#' },
      },
    },
  }, async (request, reply) => {
    try {
      autoSyncService.start();
      const status = autoSyncService.getStatus();
      reply.send({ success: true, message: 'Auto-sync iniciado', ...status });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao iniciar auto-sync');
      throw error;
    }
  });

  // ===========================================
  // PARAR AUTO-SYNC
  // ===========================================
  app.post('/sync/auto/stop', {
    schema: {
      tags: ['Auto-Sync'],
      summary: 'Parar agendamento automático de sync',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AutoSyncStatus#' },
      },
    },
  }, async (request, reply) => {
    try {
      autoSyncService.stop();
      const status = autoSyncService.getStatus();
      reply.send({ success: true, message: 'Auto-sync parado', ...status });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao parar auto-sync');
      throw error;
    }
  });

  // ===========================================
  // EXECUTAR SYNC MANUAL (fora do agendamento)
  // ===========================================
  app.post('/sync/auto/run', {
    schema: {
      tags: ['Auto-Sync'],
      summary: 'Executar sincronismo manual (fora do agendamento)',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AutoSyncRunResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      logger.info('Execução manual de auto-sync solicitada');
      const result = await autoSyncService.runSyncManual();
      reply.send(result);
    } catch (error) {
      logger.error({ err: error }, 'Erro na execução manual de auto-sync');
      throw error;
    }
  });

  // ===========================================
  // AUDITORIA - Histórico
  // ===========================================
  app.get('/sync/audit', {
    schema: {
      tags: ['Audit'],
      summary: 'Histórico de auditoria de sincronismos',
      querystring: {
        type: 'object',
        properties: {
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
          offset: { type: 'integer', minimum: 0, default: 0 },
        },
      },
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AuditHistoryResponse#' },
      },
    },
    preHandler: validate(auditQuerySchema, 'query'),
  }, async (request, reply) => {
    try {
      const { limit, offset } = request.query;
      const history = await syncController.getAuditHistory(limit, offset);
      reply.send({ success: true, data: history });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar histórico de auditoria');
      throw error;
    }
  });

  // ===========================================
  // AUDITORIA - Estatísticas
  // ===========================================
  app.get('/sync/audit/stats', {
    schema: {
      tags: ['Audit'],
      summary: 'Estatísticas de auditoria',
      security: [{ apiKey: [] }],
      response: {
        200: { $ref: 'AuditStatsResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const stats = await syncController.getAuditStats();
      reply.send({ success: true, data: stats });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar estatísticas de auditoria');
      throw error;
    }
  });
}

export default syncRoutes;