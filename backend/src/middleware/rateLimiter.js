import rateLimit from '@fastify/rate-limit';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

/**
 * Configuração de Rate Limiting
 * Protege endpoints sensíveis contra abuso
 */

export const rateLimitOptions = {
  // Configuração global
  global: false,  // Aplicar por rota via plugin
  max: 100,       // Máximo 100 requests
  timeWindow: '1 minute',  // Por minuto
  allowList: [],  // IPs permitidos sem limite
  redis: null,    // Usar memoria local (para produção, configurar Redis)
  keyGenerator: (request) => request.ip,
  errorMessage: 'Muitas requisições, tente novamente mais tarde',
  addHeaders: {
    'x-ratelimit-limit': true,
    'x-ratelimit-remaining': true,
    'x-ratelimit-reset': true,
    'retry-after': true,
  },
  skipOnError: true,  // Não bloquear se rate limiter falhar
};

/**
 * Configurações específicas por tipo de endpoint
 */
export const rateLimitConfigs = {
  // Sync endpoints - mais restritivos (operações pesadas)
  sync: {
    max: 10,
    timeWindow: '5 minutes',
    errorMessage: 'Limite de sincronismo atingido. Aguarde 5 minutos.',
  },

  // Data endpoints (Mobile) - moderado para leitura
  data: {
    max: 100,
    timeWindow: '1 minute',
    errorMessage: 'Muitas requisições de dados. Tente novamente em 1 minuto.',
  },

  // Embarque endpoints - moderado
  embarque: {
    max: 50,
    timeWindow: '1 minute',
    errorMessage: 'Muitas requisições de embarque. Tente novamente em 1 minuto.',
  },

  // Health endpoints - mais permissivos
  health: {
    max: 200,
    timeWindow: '1 minute',
  },

  // Audit endpoints - moderado
  audit: {
    max: 30,
    timeWindow: '1 minute',
  },

  // Admin endpoints - muito restritivo
  admin: {
    max: 5,
    timeWindow: '1 hour',
    errorMessage: 'Operações administrativas limitadas. Tente novamente em 1 hora.',
  },
};

/**
 * Plugin de rate limiting customizado para Fastify
 */
export async function rateLimitPlugin(app) {
  // Registra plugin base
  await app.register(rateLimit, rateLimitOptions);

  // Aplica configurações específicas por prefixo de rota
  app.addHook('onRoute', (routeOptions) => {
    const url = routeOptions.url;

    // Ordem importa: prefixos mais específicos primeiro. O branch de
    // /api/sync/audit precisa vir ANTES de /api/sync, senão é inalcançável.
    if (url.startsWith('/api/sync/audit')) {
      // Audit routes
      const config = rateLimitConfigs.audit;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    } else if (url.startsWith('/api/sync')) {
      // Sync routes
      const config = rateLimitConfigs.sync;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    } else if (url.startsWith('/api/embarque')) {
      // Embarque routes
      const config = rateLimitConfigs.embarque;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    } else if (url.startsWith('/health') || url.startsWith('/info')) {
      // Health routes
      const config = rateLimitConfigs.health;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    } else if (url.startsWith('/api/data')) {
      // Data routes (Mobile)
      const config = rateLimitConfigs.data;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    } else if (url.startsWith('/admin')) {
      // Admin routes
      const config = rateLimitConfigs.admin;
      routeOptions.config = {
        ...routeOptions.config,
        rateLimit: config,
      };
    }
  });

  logger.info('Rate limiting configurado');
}

export default rateLimitPlugin;