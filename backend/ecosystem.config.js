import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const LOGS = join(ROOT, 'logs');

// ===========================================
// PM2 Ecosystem Config para Produção
// Pesagem Expedição Backend
// ===========================================

export default {
  apps: [
    {
      name: 'pesagem-backend',
      script: 'src/server.js',
      cwd: ROOT,
      instances: 1,  // Single instance (SQLite não suporta multi-processo bem)
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3002,
        HOST: '0.0.0.0',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3002,
        HOST: '0.0.0.0',
        LOG_LEVEL: 'info',
        AUTO_SYNC_INTERVAL_MINUTES: 30,
      },
      // Logs
      error_file: join(LOGS, 'pm2-error.log'),
      out_file: join(LOGS, 'pm2-out.log'),
      log_file: join(LOGS, 'pm2-combined.log'),
      time: true,
      // Restart policy
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      // Graceful shutdown
      kill_timeout: 5000,
      wait_ready: true,
      listen_timeout: 10000,
    },
  ],
  deploy: {
    production: {
      user: 'deploy',
      host: ['seu-servidor.com'],
      ref: 'origin/main',
      repo: 'git@github.com:seu-usuario/pesagem-expedicao-backend.git',
      path: '/var/www/pesagem-backend',
      'pre-deploy-local': 'npm run build',
      'post-deploy': 'npm ci --only=production && npm run migrate && pm2 reload ecosystem.config.js --env production',
      'pre-setup': 'mkdir -p /var/log/pesagem-backend /var/www/pesagem-backend/data',
    },
  },
};