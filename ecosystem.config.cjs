// PM2 Ecosystem Configuration
// Usage: pm2 start ecosystem.config.cjs

module.exports = {
  apps: [
    {
      name: 'tiktok-bot',
      script: 'tiktok.mjs',
      interpreter: 'node',
      watch: false,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 5000,

      // Environment variables
      env: {
        NODE_ENV: 'production',
        // PHONE_NUMBER: '628123456789',   // Uncomment and set your number
        // RAPIDAPI_KEY: 'your_key_here',  // Optional: RapidAPI fallback
      },

      // Log settings
      out_file: './logs/bot-out.log',
      error_file: './logs/bot-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      merge_logs: true,
    },
  ],
};
