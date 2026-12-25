import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { app } from './app.js';
import { handleRelayConnection } from './relay.js';
import { verifyRelayUpgrade } from './twilio.js';

/**
 * The whole backend in one HTTP server: Express routes on /api/* and the
 * Twilio Conversation Relay WebSocket on /api/ws.
 *
 * Local dev:      server/local.js calls listen() on port 3001.
 * Vercel:         api/index.js exports this server as the function.
 */
export function createAppServer() {
  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    handleRelayConnection(ws);
  });
  wss.on('error', (err) => {
    console.error('[relay] WebSocket server error:', err?.message || err);
  });

  server.on('upgrade', (req, socket, head) => {
    if (!verifyRelayUpgrade(req)) {
      console.warn('[relay] rejected WebSocket upgrade: missing or invalid Twilio signature');
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  return server;
}
