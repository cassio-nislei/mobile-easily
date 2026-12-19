import { syncController } from '../services/syncController.js';
import { sqliteManager } from '../database/sqlite.js';
import { tableNames } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Rotas de Health Check e Utilitários
 */
export async function healthRoutes(app) {
  // ===========================================
  // HEALTH CHECK BÁSICO
  // ===========================================
  app.get('/health', {
    schema: {
      tags: ['Health'],
      summary: 'Health check básico',
      description: 'Verificação rápida de saúde do serviço (sem dependências externas).',
      response: {
        200: { $ref: 'HealthResponse#' },
      },
    },
  }, async (request, reply) => {
    reply.send({
      success: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      version: '1.0.0',
    });
  });

  // ===========================================
  // HEALTH CHECK COMPLETO (com dependências)
  // ===========================================
  app.get('/health/full', {
    schema: {
      tags: ['Health'],
      summary: 'Health check completo com dependências',
      description: 'Verifica saúde do Firebird e SQLite.',
      response: {
        200: { $ref: 'HealthResponse#' },
        503: { $ref: 'HealthResponse#' },
      },
    },
  }, async (request, reply) => {
    const health = await syncController.checkHealth();

    // Verifica SQLite
    let sqliteOk = false;
    try {
      sqliteManager.get('SELECT 1');
      sqliteOk = true;
    } catch {
      sqliteOk = false;
    }

    const allHealthy = health.firebird && sqliteOk;

    reply.code(allHealthy ? 200 : 503).send({
      success: allHealthy,
      status: allHealthy ? 'healthy' : 'degraded',
      checks: {
        firebird: health.firebird ? 'up' : 'down',
        sqlite: sqliteOk ? 'up' : 'down',
      },
      timestamp: health.timestamp,
    });
  });

  // ===========================================
  // INFO DO SISTEMA
  // ===========================================
  app.get('/info', {
    schema: {
      tags: ['Health'],
      summary: 'Informações do sistema e contagem de registros',
      description: 'Retorna contagem de registros por tabela e configurações atuais.',
      response: {
        200: { $ref: 'InfoResponse#' },
      },
    },
  }, async (request, reply) => {
    // Conta registros nas tabelas principais
    const counts = {};
    for (const [key, table] of Object.entries(tableNames)) {
      try {
        const result = sqliteManager.get(`SELECT COUNT(*) as count FROM ${table}`);
        counts[key] = result?.count || 0;
      } catch {
        counts[key] = -1; // Erro ou tabela não existe
      }
    }

    reply.send({
      success: true,
      database: 'SQLite (local)',
      tables: counts,
      config: {
        autoSyncEnabled: env.sync.autoSyncIntervalMinutes > 0,
        autoSyncIntervalMinutes: env.sync.autoSyncIntervalMinutes,
        batchSize: env.sync.batchSize,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // ===========================================
  // RESET/REINICIAR BANCO LOCAL (CUIDADO: APAGA DADOS)
  // ===========================================
  app.post('/admin/reset-local-db', {
    schema: {
      tags: ['Admin'],
      summary: 'Resetar banco SQLite local (CUIDADO: apaga dados)',
      description: 'Remove todas as tabelas e reexecuta migrations. Use apenas em desenvolvimento.',
      security: [{ apiKey: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        403: { $ref: 'ErrorResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    // Endpoint destrutivo: apaga todas as tabelas locais.
    // Nunca pode rodar em produção, independente de autenticação.
    if (env.nodeEnv === 'production') {
      logger.warn('Reset do banco local bloqueado em produção');
      return reply.code(403).send({
        success: false,
        error: {
          message: 'Endpoint disponível apenas em ambiente de desenvolvimento',
          code: 'FORBIDDEN',
        },
        timestamp: new Date().toISOString(),
      });
    }

    try {
      logger.warn('Reset do banco local solicitado');

      // Dropa todas as tabelas, incluindo schema_migrations: sem isso, o
      // controle de migrations continuaria marcando tudo como executado e
      // runMigrations() não recriaria o schema, deixando o banco vazio.
      const tables = [...Object.values(tableNames), 'schema_migrations'];
      for (const table of tables) {
        sqliteManager.exec(`DROP TABLE IF EXISTS ${table}`);
      }

      // Reexecuta migrations
      const { runMigrations } = await import('../database/migrate.js');
      await runMigrations();

      reply.send({
        success: true,
        message: 'Banco local resetado e migrations reaplicadas',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao resetar banco local');
      throw error;
    }
  });
}

export default healthRoutes;