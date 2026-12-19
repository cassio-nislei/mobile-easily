import Fastify from 'fastify';
import { swaggerOptions } from './src/config/swagger.js';
import { syncRoutes } from './src/routes/syncRoutes.js';

console.log('Starting...');
const app = Fastify({ logger: false });
console.log('Fastify created');

try {
  await app.register(import('@fastify/swagger'), { openapi: swaggerOptions.openapi });
  console.log('Swagger registered');

  for (const [name, schema] of Object.entries(swaggerOptions.openapi.components.schemas)) {
    app.addSchema({ ...schema, $id: name });
  }
  console.log('Schemas added');

  await app.register(syncRoutes, { prefix: '/api' });
  console.log('Sync routes registered');

  await app.listen({ port: 3201, host: '0.0.0.0' });
  console.log('Listening on 3201');
} catch (e) {
  console.error('ERROR:', e);
  process.exit(1);
}

// Keep alive
setInterval(() => {}, 1000);