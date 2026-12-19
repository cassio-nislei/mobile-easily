import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Middleware de tratamento de erros global
 */
export async function errorHandler(app) {
  app.setErrorHandler(async (error, request, reply) => {
    const statusCode = error.statusCode || error.status || 500;

    // Log do erro
    logger.error({
      err: error,
      url: request.url,
      method: request.method,
      statusCode,
    }, 'Erro na requisição');

    // Resposta padronizada
    // O stack só é exposto quando NODE_ENV foi DEFINIDO explicitamente como
    // development. env.nodeEnv tem default 'development', então checar apenas
    // env.nodeEnv vazar stack em produção com NODE_ENV ausente.
    const response = {
      success: false,
      error: {
        message: statusCode === 500 ? 'Erro interno do servidor' : error.message,
        code: error.code || 'INTERNAL_ERROR',
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
      },
      timestamp: new Date().toISOString(),
    };

    // Headers CORS para erro
    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');

    reply.code(statusCode).send(response);
  });

  // Handler para rotas não encontradas
  app.setNotFoundHandler(async (request, reply) => {
    reply.code(404).send({
      success: false,
      error: {
        message: `Rota não encontrada: ${request.method} ${request.url}`,
        code: 'NOT_FOUND',
      },
      timestamp: new Date().toISOString(),
    });
  });
}

export default errorHandler;