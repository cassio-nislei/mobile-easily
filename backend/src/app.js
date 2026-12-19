import Fastify from 'fastify';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiKeyAuth } from './middleware/validation.js';
import { rateLimitPlugin } from './middleware/rateLimiter.js';
import metrics from './middleware/metrics.js';
import { syncRoutes } from './routes/syncRoutes.js';
import { mobileSyncRoutes } from './routes/mobileSyncRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { embarqueRoutes } from './routes/embarqueRoutes.js';
import { dataRoutes } from './routes/dataRoutes.js';
import { desossaMiudosRoutes } from './routes/desossaMiudosRoutes.js';
import { sqliteManager } from './database/sqlite.js';
import { runMigrations } from './database/migrate.js';
import { autoSyncService } from './services/autoSyncService.js';
import { swaggerOptions } from './config/swagger.js';
import pino from 'pino';

/**
 * Cria e configura a aplicação Fastify
 */
export async function createApp() {
  const app = Fastify({
    logger: false, // Usamos pino customizado
    ajv: {
      customOptions: {
        coerceTypes: 'array', // Permite coerção de tipos em query params
        keywords: ['example'], // Permite keyword 'example' do OpenAPI
      },
    },
  });

  // ===========================================
  // PLUGINS E CONFIGURAÇÕES
  // ===========================================

  // CORS
  await app.register(import('@fastify/cors'), {
    origin: true, // Permite todas as origens (ajustar em produção)
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  });

  // Parser de body
  await app.register(import('@fastify/formbody'));
  await app.register(import('@fastify/multipart'));

  // Rate Limiting
  await rateLimitPlugin(app);

  // Swagger/OpenAPI Documentation
  // O plugin @fastify/swagger espera um objeto com propriedade `openapi`,
  // não o objeto openapi direto. Passar direto perde securitySchemes e security.
  await app.register(import('@fastify/swagger'), { openapi: swaggerOptions.openapi });

  // Registra os schemas do OpenAPI no app Fastify com $id.
  // Sem isso, as rotas que usam `$ref: 'HealthResponse#'` falham ao
  // montar o schema de serialização (FST_ERR_SCH_SERIALIZATION_BUILD).
  for (const [name, schema] of Object.entries(swaggerOptions.openapi.components.schemas)) {
    app.addSchema({ ...schema, $id: name });
  }

  await app.register(import('@fastify/swagger-ui'), {
    routePrefix: '/docs',
    uiConfig: swaggerOptions.uiConfig,
    staticCSP: true,
    transformStaticCSP: (header) => header,
  });

  // ===========================================
  // MIDDLEWARES GLOBAIS
  // ===========================================

  // Error handler
  await errorHandler(app);

  // Request/Response metrics
  app.addHook('onRequest', async (request, reply) => {
    request.startTime = Date.now();
    request.reqSize = request.headers['content-length'] ? parseInt(request.headers['content-length']) : 0;
  });

  app.addHook('onResponse', async (request, reply) => {
    const duration = Date.now() - request.startTime;
    const route = request.routeOptions?.url || request.url;
    const resSize = reply.getHeader('content-length') ? parseInt(reply.getHeader('content-length')) : 0;

    metrics.recordHttpMetrics(request.method, route, reply.statusCode, duration, request.reqSize, resSize);

    if (duration > 1000) {
      console.warn(`Slow request: ${request.method} ${route} - ${duration}ms`);
    }
  });

  // ===========================================
  // AUTH GLOBAL (API KEY)
  // ===========================================

  // Rotas públicas: health checks e documentação Swagger.
  // O match é por prefixo para cobrir /health/full e os assets de /docs/*.
  const PUBLIC_PATHS = ['/health', '/docs'];

  // IMPORTANTE: hooks só se aplicam a rotas registradas DEPOIS deles, por isso
  // este preHandler precisa vir antes do registro das rotas abaixo.
  // apiKeyAuth é no-op quando API_KEY não está configurada (dev sem chave).
  app.addHook('preHandler', async (request, reply) => {
    const path = request.url.split('?')[0];
    const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
    if (isPublic) return;

    const authorized = await apiKeyAuth(request, reply);
    if (!authorized) return reply;
  });

  // ===========================================
  // ROTAS
  // ===========================================

  // Health check (sem auth)
  await app.register(healthRoutes, { prefix: '' });

  // API routes
  await app.register(syncRoutes, { prefix: '/api' });
  await app.register(mobileSyncRoutes, { prefix: '/api' });
  await app.register(embarqueRoutes, { prefix: '/api' });
  await app.register(dataRoutes, { prefix: '/api' });
  await app.register(desossaMiudosRoutes, { prefix: '/api' });

  // Metrics endpoint (Prometheus)
  app.get('/metrics', async (request, reply) => {
    reply.header('Content-Type', metrics.register.contentType);
    reply.send(await metrics.register.metrics());
  });

  // Rota raiz
  app.get('/', async (request, reply) => {
    reply.send({
      name: 'Pesagem Expedição Backend',
      version: '1.0.0',
      description: 'API para sincronismo de dados de expedição de frigorífico',
      endpoints: {
        health: 'GET /health',
        healthFull: 'GET /health/full',
        info: 'GET /info',
        metrics: 'GET /metrics',
        docs: 'GET /docs',
        syncDownload: 'POST /api/sync/download',
        syncUpload: 'POST /api/sync/upload',
        syncFull: 'POST /api/sync/full',
        mobileSyncConfirm: 'POST /api/mobile-sync/events',
        autoSyncStatus: 'GET /api/sync/auto/status',
        autoSyncStart: 'POST /api/sync/auto/start',
        autoSyncStop: 'POST /api/sync/auto/stop',
        autoSyncRun: 'POST /api/sync/auto/run',
        audit: 'GET /api/sync/audit',
        auditStats: 'GET /api/sync/audit/stats',
        createEmbarque: 'POST /api/embarque',
        addCaixa: 'POST /api/embarque/caixa',
        getEmbarque: 'GET /api/embarque/:id',
        listEmbarques: 'GET /api/embarque',
        pendingSync: 'GET /api/embarque/pendentes/sync',
        // Data endpoints (Mobile)
        listPedidos: 'GET /api/data/pedidos',
        listItens: 'GET /api/data/itens',
        listClientes: 'GET /api/data/clientes',
        listProdutos: 'GET /api/data/produtos',
        pedidoCompleto: 'GET /api/data/pedidos/:numpedido/completo',
        syncInfo: 'GET /api/data/sync-info',
        // Desossa/Miudos endpoints
        listDesossa: 'GET /api/data/desossa',
        listMiudos: 'GET /api/data/miudos',
        getDesossa: 'GET /api/data/desossa/:codigo',
        getMiudos: 'GET /api/data/miudos/:codigo',
        desossaStatusCount: 'GET /api/data/desossa/meta/status-count',
        miudosStatusCount: 'GET /api/data/miudos/meta/status-count',
      },
      timestamp: new Date().toISOString(),
    });
  });

  // ===========================================
  // INICIALIZAÇÃO DO BANCO
  // ===========================================
  try {
    // Inicializa SQLite
    sqliteManager.init();

    // Executa migrations
    await runMigrations();

    console.log('✅ Banco de dados inicializado');
  } catch (error) {
    console.error('❌ Erro ao inicializar banco:', error);
    throw error;
  }

  // ===========================================
  // AUTO-SYNC (inicia se habilitado)
  // ===========================================
  autoSyncService.start();

  // Atualiza métrica de próxima execução do auto-sync
  const status = autoSyncService.getStatus();
  if (status.nextRun) {
    metrics.updateAutoSyncNextRun(new Date(status.nextRun).getTime() / 1000);
  }

  return app;
}

export default createApp;