import { config } from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Carrega .env do diretório backend
config({ path: resolve(__dirname, '../../.env') });

/**
 * Valida e exporta configurações de ambiente
 */
export const env = {
  // Servidor
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  host: process.env.HOST || '0.0.0.0',

  // Firebird
  firebird: {
    host: process.env.FB_HOST || 'localhost',
    port: parseInt(process.env.FB_PORT || '3050', 10),
    database: process.env.FB_DATABASE || '',
    user: process.env.FB_USER || 'SYSDBA',
    password: process.env.FB_PASSWORD || 'masterkey',
    charset: process.env.FB_CHARSET || 'UTF8',
    role: process.env.FB_ROLE || null,
    maxPool: parseInt(process.env.FB_MAX_POOL || '10', 10),
    minPool: parseInt(process.env.FB_MIN_POOL || '2', 10),
  },

  // SQLite
  sqlite: {
    path: process.env.SQLITE_PATH || './data/local.db',
  },

  // Sync
  sync: {
    autoSyncIntervalMinutes: parseInt(process.env.AUTO_SYNC_INTERVAL_MINUTES || '30', 10),
    timeoutMs: parseInt(process.env.SYNC_TIMEOUT_MS || '120000', 10),
    batchSize: parseInt(process.env.SYNC_BATCH_SIZE || '500', 10),
  },

  // Logs
  log: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/app.log',
  },

  // Segurança
  apiKey: process.env.API_KEY || '',
};

/**
 * Valida configurações obrigatórias
 */
export function validateEnv() {
  const errors = [];

  if (!env.firebird.database) {
    errors.push('FB_DATABASE é obrigatório');
  }

  if (env.sync.autoSyncIntervalMinutes < 0) {
    errors.push('AUTO_SYNC_INTERVAL_MINUTES deve ser >= 0');
  }

  if (errors.length > 0) {
    throw new Error(`Configuração inválida:\n${errors.join('\n')}`);
  }

  return true;
}

export default env;