module.exports = {
  apps: [
    {
      name: 'rentalps-virtual',
      script: './server/index.js',
      instances: 1, // Gunakan 1 instance untuk in-memory Socket.io room & billing timer state
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'development',
        PORT: 3001,
        CLIENT_ORIGIN: 'http://localhost:5173',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3001,
        CLIENT_ORIGIN: 'https://rentalps.example.com',
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      autorestart: true,
      restart_delay: 3000,
    },
  ],
};
