// Wrapper CommonJS do ecosystem.config.js (ESM) — o PM2 7.x não resolve
// `export default` em .js quando o package.json é "type": "module".
// Mesmo conteúdo do config original; mantém uma única fonte de verdade.
const path = require('node:path');

const ROOT = __dirname;
const LOGS = path.join(ROOT, 'logs');

module.exports = {
  apps: [
    {
      name: 'pesagem-backend',
      script: 'src/server.js',
      cwd: ROOT,
      instances: 1, // Single instance (SQLite não suporta multi-processo bem)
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
      error_file: path.join(LOGS, 'pm2-error.log'),
      out_file: path.join(LOGS, 'pm2-out.log'),
      log_file: path.join(LOGS, 'pm2-combined.log'),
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
};