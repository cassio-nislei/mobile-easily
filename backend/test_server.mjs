import Fastify from 'fastify';
import { swaggerOptions } from './src/config/swagger.js';
import { syncRoutes } from './src/routes/syncRoutes.js';
import { desossaMiudosRoutes } from './src/routes/desossaMiudosRoutes.js';

const app = Fastify({ logger: false });
await app.register(import('@fastify/swagger'), { openapi: swaggerOptions.openapi });
for (const [name, schema] of Object.entries(swaggerOptions.openapi.components.schemas)) {
  app.addSchema({ ...schema, $id: name });
}

await app.register(syncRoutes, { prefix: '/api' });
await app.register(desossaMiudosRoutes, { prefix: '/api' });

await app.listen({ port: 3201, host: '0.0.0.0' });
console.log('Listening on 3201');