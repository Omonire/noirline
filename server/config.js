import 'dotenv/config';

const stripTrailingSlash = (value = '') => value.replace(/\\/+$/, '');
const isTrue = (value) => ['1', 'true', 'yes', 'on'].includes(String(value || '').toLowerCase());

const openaiApiKey = (process.env.OPENAI_API_KEY || '').trim();
const openaiBaseUrl = (process.env.OPENAI_BASE_URL || '').trim();

// A Groq key starts with gsk_. With only that key set, use Groq's
// OpenAI-compatible endpoint and a fast model that supports tool calls.
const usesGroq =
  /api\\.groq\\.com/i.test(openaiBaseUrl) || (!openaiBaseUrl && openaiApiKey.startsWith('gsk_'));

export const config = {
  port: Number(process.env.PORT || 3001),

  // Neon
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || '',

  // LLM (OpenAI, Groq, or any OpenAI-compatible endpoint)
  openaiApiKey,
  openaiModel: process.env.OPENAI_MODEL || (usesGroq ? 'openai/gpt-oss-120b' : 'gpt-4o-mini'),
  openaiBaseUrl: openaiBaseUrl || (usesGroq ? 'https://api.groq.com/openai/v1' : undefined),

  // Twilio: API keys authenticate REST API requests; the Auth Token is
  // still required to validate incoming webhook and WebSocket signatures.
  twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
  twilioApiKeySid: process.env.TWILIO_API_KEY || process.env.TWILIO_API_KEY_SID || '',
  twilioApiKeySecret: process.env.TWILIO_API_SECRET || '',
  twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || '',
  demoPhoneNumber: process.env.DEMO_PHONE_NUMBER || '',
  publicBaseUrl: stripTrailingSlash(process.env.PUBLIC_BASE_URL || ''),
  skipTwilioValidation: isTrue(process.env.SKIP_TWILIO_VALIDATION),

  // Voice (Conversation Relay TTS)
  ttsProvider: process.env.TWILIO_TTS_PROVIDER || 'ElevenLabs',
  voice: process.env.TWILIO_VOICE || 'UgBBYS2sOqTuMpoF3BR0-v4',
  language: process.env.TWILIO_LANGUAGE || 'en-US',
};

const isLocalHost = (host) => /^(localhost|127\\.0\\.0\\.1|\\[::1\\])(:\\d+)?$/i.test(host);

/** Public origin (https://...) that Twilio uses to reach this app. */
export function originForRequest(req) {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3001').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || (isLocalHost(host) ? 'http' : 'https')).split(',')[0].trim();
  return `${proto}://${host}`;
}

/**
 * The exact wss:// URL written into the TwiML <ConversationRelay url="...">.
 * Twilio signs this exact string on the WebSocket upgrade, so both places
 * must build it with this one function.
 */
export function relayUrlForRequest(req) {
  return `${originForRequest(req).replace(/^http/, 'ws')}/api/ws`;
}
