import pino from 'pino';
import { env } from '../config/env.js';
import { apiKeyAuth, mobileSyncBatchSchema, validate } from '../middleware/validation.js';
import { mobileSyncService } from '../services/mobileSyncService.js';

const logger = pino({ level: env.log.level });

/**
 * Recebe operações do mobile, mantém o staging durável e confirma cada
 * snapshot nas tabelas ERP do Firebird antes de responder como aceito.
 */
export async function mobileSyncRoutes(app, options = {}) {
  const syncService = options.service ?? mobileSyncService;
  const routeOptions = {
    schema: {
      tags: ['Mobile Sync'],
      summary: 'Confirmar operações do mobile no Firebird',
      description: 'Persiste o snapshot no SQLite e confirma cada operação em EMBARQUE ou EMBARQUECX no Firebird. Apenas accepted/already_processed representam confirmação do ERP. Ao confirmar, o pedido (c000056) referenciado em CODPEDIDO e gravado com STATUS = \'1\' na mesma transacao.',
      security: [{ apiKey: [] }],
    },
    preHandler: [apiKeyAuth, validate(mobileSyncBatchSchema)],
  };

  const stageOperations = async (request, reply) => {
    try {
      logger.info({
        deviceId: request.body?.deviceId,
        operations: request.body?.operations?.length ?? 0,
      }, 'Requisição de sincronismo mobile recebida');
      const result = await syncService.stageBatch(request.body);
      logger.info({
        deviceId: result.deviceId,
        accepted: result.accepted,
        alreadyProcessed: result.alreadyProcessed,
        rejected: result.rejected,
        pending: result.pending,
        conflicts: result.conflicts,
      }, 'Resultado do sincronismo mobile');
      reply.send(result);
    } catch (error) {
      logger.error({ err: error }, 'Erro ao confirmar operações do mobile no Firebird');
      throw error;
    }
  };

  // Endpoint do contrato de outbox mobile.
  await app.post('/mobile-sync/events', routeOptions, stageOperations);
  // Aliases mantidos para clientes que já conhecem os namespaces legados.
  await app.post('/sync/mobile', routeOptions, stageOperations);
  await app.post('/mobile-sync', routeOptions, stageOperations);
}

export default mobileSyncRoutes;
