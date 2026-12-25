import twilio from 'twilio';
import { config, originForRequest, relayUrlForRequest } from './config.js';
import { CASES } from './cases.js';

// Words Twilio's speech recognition should expect on this line.
const HINTS = [
  'Noirline',
  'Marlowe Vance',
  'night line',
  'Blue Hour',
  'Vogue Ballroom',
  'Azure Star',
  'Pier Nine',
  ...CASES.flatMap((caseFile) => [caseFile.title, ...caseFile.suspects.map((s) => s.name)]),
]
  .filter(Boolean)
  .filter((value, index, list) => list.indexOf(value) === index)
  .join(',');

let apiClient = null;
let apiClientCredentials = '';

/**
 * Return an authenticated Twilio REST API client when API-key credentials are
 * configured. The Account Auth Token remains separate and is used only for
 * request-signature validation below.
 */
export function getTwilioClient() {
  const { twilioAccountSid, twilioApiKeySid, twilioApiKeySecret } = config;
  if (!twilioAccountSid || !twilioApiKeySid || !twilioApiKeySecret) return null;

  const credentials = `${twilioAccountSid}:${twilioApiKeySid}:${twilioApiKeySecret}`;
  if (!apiClient || apiClientCredentials !== credentials) {
    apiClient = twilio(twilioApiKeySid, twilioApiKeySecret, { accountSid: twilioAccountSid });
    apiClientCredentials = credentials;
  }
  return apiClient;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Validate a normal Twilio webhook (POST form) against X-Twilio-Signature. */
export function verifyWebhook(req, url) {
  if (config.skipTwilioValidation) return true;
  if (!config.twilioAuthToken) {
    console.warn('[twilio] TWILIO_AUTH_TOKEN is not set: webhook signature check skipped');
    return true;
  }
  const signature = req.headers['x-twilio-signature'];
  if (!signature) return false;
  try {
    return twilio.validateRequest(config.twilioAuthToken, String(signature), url, req.body || {});
  } catch (err) {
    console.error('[twilio] webhook signature validation failed:', err.message);
    return false;
  }
}

/**
 * Validate the WebSocket upgrade request. Twilio signs the exact wss:// URL
 * that was written into the TwiML `url` attribute (not an https:// version of
 * it), so relayUrlForRequest() is used here too.
 */
export function verifyRelayUpgrade(req) {
  if (config.skipTwilioValidation) return true;
  if (!config.twilioAuthToken) return true;
  const signature = req.headers['x-twilio-signature'];
  if (!signature) return false;
  try {
    return twilio.validateRequest(config.twilioAuthToken, String(signature), relayUrlForRequest(req), {});
  } catch (err) {
    console.error('[twilio] relay upgrade signature validation failed:', err.message);
    return false;
  }
}

/** The TwiML that hands the call to Conversation Relay. */
export function buildRelayTwiml(req, { greeting }) {
  const relayUrl = relayUrlForRequest(req);
  const actionUrl = `${originForRequest(req)}/api/connect-action`;

  const attributes = [
    ['url', relayUrl],
    ['welcomeGreeting', greeting],
    ['welcomeGreetingInterruptible', 'speech'],
    ['language', config.language],
    ['ttsProvider', config.ttsProvider],
    ['transcriptionProvider', 'Deepgram'],
    ['speechModel', 'nova-3-general'],
    // Semantics-aware turn taking: Conversation Relay decides when the caller is done.
    ['turnDetection', 'true'],
    ['speechTimeout', '2000'],
    // The caller can always talk over the detective.
    ['interruptible', 'any'],
    ['interruptSensitivity', 'medium'],
    // "yeah", "uh-huh" should not cut him off mid-sentence.
    ['ignoreBackchannel', 'true'],
    // Do not let his own voice from the caller's speaker interrupt him.
    ['echoPromptFiltering', 'true'],
    // If the Vercel function recycles mid-call, keep the call alive and reconnect.
    ['applicationReconnect', 'true'],
    ['hints', HINTS],
  ];
  if (config.voice) attributes.push(['voice', config.voice]);

  const attributeText = attributes.map(([key, value]) => `${key}="${escapeXml(value)}"`).join(' ');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Response>',
    `  <Connect action="${escapeXml(actionUrl)}">`,
    `    <ConversationRelay ${attributeText}>`,
    `      <Parameter name="greeting" value="${escapeXml(greeting)}" />`,
    '    </ConversationRelay>',
    '  </Connect>',
    '</Response>',
  ].join('\n');
}
