import Fastify from 'fastify';
import { env } from './src/config/env.js';
import { errorHandler } from './src/middleware/errorHandler.js';
import { apiKeyAuth } from './src/middleware/validation.js';
import { rateLimitPlugin } from './src/middleware/rateLimiter.js';
import metrics from './src/middleware/metrics.js';
import { syncRoutes } from './src/routes/syncRoutes.js';
import { mobileSyncRoutes } from './src/routes/mobileSyncRoutes.js';
import { healthRoutes } from './src/routes/healthRoutes.js';
import { embarqueRoutes } from './src/routes/embarqueRoutes.js';
import { dataRoutes } from './src/routes/dataRoutes.js';
import { desossaMiudosRoutes } from './src/routes/desossaMiudosRoutes.js';
import { sqliteManager } from './src/database/sqlite.js';
import { runMigrations } from './src/database/migrate.js';
import { autoSyncService } from './src/services/autoSyncService.js';
import { swaggerOptions } from './src/config/swagger.js';
import pino from 'pino';

const log = (msg) => { console.log(msg); console.log.flush?.(); };

async function createApp() {
  const app = Fastify({
    logger: false,
    ajv: {
      customOptions: {
        coerceTypes: 'array',
        keywords: ['example'],
      },
    },
  });
  log('Fastify created');

  // CORS
  await app.register(import('@fastify/cors'), {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  });
  log('CORS registered');

  // Parser de body
  await app.register(import('@fastify/formbody'));
  await app.register(import('@fastify/multipart'));
  log('Body parsers registered');

  // Rate Limiting
  await rateLimitPlugin(app);
  log('Rate limiting registered');

  // Swagger
  await app.register(import('@fastify/swagger'), { openapi: swaggerOptions.openapi });
  for (const [name, schema] of Object.entries(swaggerOptions.openapi.components.schemas)) {
    app.addSchema({ ...schema, $id: name });
  }
  await app.register(import('@fastify/swagger-ui'), {
    routePrefix: '/docs',
    uiConfig: swaggerOptions.uiConfig,
    staticCSP: true,
    transformStaticCSP: (header) => header,
  });
  log('Swagger registered');

  // Error handler
  await errorHandler(app);
  log('Error handler registered');

  // Metrics hooks
  app.addHook('onRequest', async (request, reply) => {
    request.startTime = Date.now();
    request.reqSize = request.headers['content-length'] ? parseInt(request.headers['content-length']) : 0;
  });

  app.addHook('onResponse', async (request, reply) => {
    const duration = Date.now() - request.startTime;
    const route = request.routeOptions?.url || request.url;
    const resSize = reply.getHeader('content-length') ? parseInt(reply.getHeader('content-length')) : 0;
    metrics.recordHttpMetrics(request.method, route, reply.statusCode, duration, request.reqSize, resSize);
  });
  log('Metrics hooks added');

  // Auth hook
  const PUBLIC_PATHS = ['/health', '/docs'];
  app.addHook('preHandler', async (request, reply) => {
    const path = request.url.split('?')[0];
    const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + '/'));
    if (isPublic) return;
    const authorized = await apiKeyAuth(request, reply);
    if (!authorized) return reply;
  });
  log('Auth hook added');

  // Routes
  await app.register(healthRoutes, { prefix: '' });
  log('Health routes registered');

  await app.register(syncRoutes, { prefix: '/api' });
  log('Sync routes registered');

  await app.register(mobileSyncRoutes, { prefix: '/api' });
  log('Mobile sync routes registered');

  await app.register(embarqueRoutes, { prefix: '/api' });
  log('Embarque routes registered');

  await app.register(dataRoutes, { prefix: '/api' });
  log('Data routes registered');

  await app.register(desossaMiudosRoutes, { prefix: '/api' });
  log('Desossa/Miudos routes registered');

  // Metrics endpoint
  app.get('/metrics', async (request, reply) => {
    reply.header('Content-Type', metrics.register.contentType);
    reply.send(await metrics.register.metrics());
  });

  // Root
  app.get('/', async (request, reply) => {
    reply.send({ name: 'Test' });
  });
  log('Root route added');

  // DB init
  try {
    sqliteManager.init();
    await runMigrations();
    log('DB initialized');
  } catch (error) {
    console.error('DB error:', error);
    throw error;
  }

  log('createApp complete');
  return app;
}

createApp().then(app => {
  log('App created successfully');
  app.listen({ port: 3201, host: '0.0.0.0' }).then(() => {
    log('Listening on 3201');
  }).catch(e => {
    console.error('Listen error:', e);
  });
}).catch(e => {
  console.error('CreateApp error:', e);
});