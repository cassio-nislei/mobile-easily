module.exports = {
  apps: [
    {
      name: 'paineis-back',
      script: 'index.js',
      cwd: 'server',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      env: {
        PORT: '3333',
        API_PORT: '3333'
      }
    },
    {
      name: 'paineis-front',
      script: 'npm',
      args: 'run dev',
      cwd: 'client',
      instances: 1,
      autorestart: true,
      max_restarts: 10,
      env: {
        PORT: '5173'
      }
    }
  ]
};
