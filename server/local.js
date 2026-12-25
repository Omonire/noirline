import { createAppServer } from './server.js';
import { config } from './config.js';

const server = createAppServer();

server.listen(config.port, () => {
  console.log(`[noirline] Express + relay WebSocket listening on http://localhost:${config.port} (ws: /api/ws)`);
  if (!config.databaseUrl) {
    console.log('[noirline] DATABASE_URL is not set: using the built-in case deck, nothing is saved.');
  }
  if (!config.openaiApiKey) {
    console.log('[noirline] OPENAI_API_KEY is not set: the detective cannot think yet.');
  }
  if (!config.twilioAuthToken) {
    console.log('[noirline] TWILIO_AUTH_TOKEN is not set: Twilio signature checks are skipped.');
  }
});

const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
