// PM2 apps of Docuflow on the office PC. Start both with: pm2 start ecosystem.config.cjs
// Ports come from the .env files: backend PORT (5100), frontend VITE_DEV_PORT (5180).
// First time on a PC run deploy\setup-office.bat; after a git pull run deploy\update.bat.

const path = require('node:path')

const logs = path.join(__dirname, 'logs')

module.exports = {
  apps: [
    {
      name: 'docuflow-api',
      cwd: path.join(__dirname, 'backend'),
      script: 'src/server.js',
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
      max_memory_restart: '700M',
      out_file: path.join(logs, 'api-out.log'),
      error_file: path.join(logs, 'api-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
    {
      // serves the built frontend (frontend/dist) and passes /api on to docuflow-api
      name: 'docuflow-web',
      cwd: path.join(__dirname, 'frontend'),
      script: 'node_modules/vite/bin/vite.js',
      args: 'preview',
      autorestart: true,
      restart_delay: 5000,
      out_file: path.join(logs, 'web-out.log'),
      error_file: path.join(logs, 'web-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
}
