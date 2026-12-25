// Vercel function entry point.
// Vercel runs this as one Node.js function (Fluid compute): Express serves
// /api/* and the same HTTP server accepts Twilio Conversation Relay
// WebSocket upgrades on /api/ws. Nothing is deployed separately.
import { createAppServer } from '../server/server.js';

const server = createAppServer();

export default server;
