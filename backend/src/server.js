import { createApp } from './app.js';
import env, { validateEnv } from './config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

/**
 * Entry point do servidor
 */
async function start() {
  try {
    // Valida configurações
    validateEnv();
    logger.info('Configurações validadas');

    // Cria app
    const app = await createApp();
    logger.info('Aplicação criada');

    // Inicia servidor
    await app.listen({ port: env.port, host: env.host });

    logger.info({ port: env.port, host: env.host }, '🚀 Servidor iniciado');
    logger.info(`📖 Documentação: http://${env.host}:${env.port}/`);
    logger.info(`❤️  Health: http://${env.host}:${env.port}/health`);
    logger.info(`🔄 Sync API: http://${env.host}:${env.port}/api/sync/*`);

    // ecosystem.config.js usa wait_ready: true — o PM2 só considera o
    // processo "online" depois desta mensagem. Sem ela, o PM2 derruba e
    // reinicia o app em loop. Fora do PM2 (process.send indefinido) é no-op.
    if (typeof process.send === 'function') {
      process.send('ready');
    }

    // Graceful shutdown
    const shutdown = async (signal) => {
      logger.info({ signal }, 'Recebido sinal de desligamento...');
      await app.close();
      logger.info('Servidor finalizado');
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (error) {
    logger.error({ err: error }, 'Falha ao iniciar servidor');
    process.exit(1);
  }
}

start();