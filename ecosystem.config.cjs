// PM2 app of Docuflow on the office PC. Start with: pm2 start ecosystem.config.cjs
// One process, like EagleView: the API (PORT in backend\.env, 5002 on the office PC) also serves the built frontend
// (frontend "npm run build" writes frontend\dist), so the app and /api share one port.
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
  ],
}
