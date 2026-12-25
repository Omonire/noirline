import { CASES } from './cases.js';
import * as db from './db.js';
import { pickCaseForCaller, allSolvedFor } from './game.js';
import { runTurn } from './agent.js';

const SILENCE_NUDGE_MS = 16000;
const SILENCE_HANGUP_MS = 18000;
const APPOLOGY_LINE = "Sorry, pal. The line went dead for a second there. Say that again?";

/**
 * One WebSocket connection from Twilio Conversation Relay.
 *
 * Twilio -> us: setup, prompt, interrupt, dtmf, error, info
 * us -> Twilio: { type: "text", token, last }, { type: "end" }
 */
export function handleRelayConnection(ws) {
  const session = {
    ws,
    closed: false,
    ready: false,
    callSid: null,
    phone: null,
    turns: [],
    caller: null,
    allCases: [],
    caseFile: null,
    startedCaseId: null,
    allSolved: false,
    caseFresh: true,
    caseNonce: 0,
    abort: null,
    silenceTimer: null,
    chain: Promise.resolve(),
    finalized: false,
  };

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (message.type === 'setup') {
      queue(session, () => onSetup(session, message));
      return;
    }

    if (message.type === 'prompt') {
      // We do not ask for partial prompts, so only the final transcript is used.
      const text = String(message.voicePrompt || '').trim();
      if (message.last === false || !text) return;
      abortCurrent(session);
      clearSilence(session);
      queue(session, () => onPrompt(session, text));
      return;
    }

    if (message.type === 'interrupt') {
      // The caller talked over the detective. Stop generating and stop sending.
      abortCurrent(session);
      return;
    }

    if (message.type === 'error') {
      console.warn('[relay] Conversation Relay error:', message.description || message);
      return;
    }

    if (message.type === 'info') {
      return;
    }
  });

  ws.on('close', () => {
    session.closed = true;
    abortCurrent(session);
    clearSilence(session);
    finalizeCall(session);
  });

  ws.on('error', (err) => {
    console.error('[relay] socket error:', err?.message || err);
  });
}

function queue(session, task) {
  session.chain = session.chain
    .then(task)
    .catch((err) => console.error('[relay] handler failed:', err?.message || err));
}

// ---- Outgoing messages ---------------------------------------------------

function send(session, payload) {
  if (session.closed) return false;
  if (session.ws.readyState !== 1) return false;
  try {
    session.ws.send(JSON.stringify(payload));
    return true;
  } catch (err) {
    console.error('[relay] send failed:', err.message);
    return false;
  }
}

function abortCurrent(session) {
  if (!session.abort) return;
  try {
    session.abort.abort();
  } catch {
    // ignore
  }
}

// ---- Silence handling ----------------------------------------------------

function clearSilence(session) {
  if (session.silenceTimer) {
    clearTimeout(session.silenceTimer);
    session.silenceTimer = null;
  }
}

function scheduleSilence(session, stage = 'nudge') {
  clearSilence(session);
  if (session.closed) return;
  session.silenceTimer = setTimeout(() => {
    session.silenceTimer = null;
    if (session.closed) return;

    if (stage === 'nudge') {
      const line = 'You still with me, pal?';
      send(session, { type: 'text', token: line, last: true });
      session.turns.push({ role: 'assistant', text: line, at: new Date().toISOString() });
      persist(session);
      scheduleSilence(session, 'hangup');
      return;
    }

    // Still nothing. Hand the call back to Twilio; the Connect action ends it.
    send(session, {
      type: 'end',
      handoffData: JSON.stringify({ reasonCode: 'silence', reason: 'Caller went quiet' }),
    });
    try {
      session.ws.close(1000, 'silence');
    } catch {
      // ignore
    }
  }, stage === 'nudge' ? SILENCE_NUDGE_MS : SILENCE_HANGUP_MS);
}

// ---- Persistence ---------------------------------------------------------

async function persist(session) {
  if (!db.databaseEnabled() || !session.callSid) return;
  try {
    await db.saveCallTurns({
      callSid: session.callSid,
      phone: session.phone,
      caseId: session.startedCaseId || session.caseFile?.id || null,
      turns: session.turns,
    });
  } catch (err) {
    console.error('[relay] could not save transcript:', err.message);
  }
}

async function finalizeCall(session) {
  if (!session.callSid || session.finalized) return;
  session.finalized = true;
  if (!db.databaseEnabled()) return;
  try {
    await persist(session);
    // Do not overwrite a call that was closed by the Connect action already.
    await db.finishCall(session.callSid).catch(() => {});
  } catch (err) {
    console.error('[relay] could not finalize call:', err.message);
  }
}

// ---- Twilio events -------------------------------------------------------

async function onSetup(session, message) {
  const callSid = message.callSid || `call-${Date.now()}`;
  const phone = message.from || 'unknown';
  const greeting = message.customParameters?.greeting || '';
  session.callSid = callSid;
  session.phone = phone;
  const reconnecting = message.connectionType === 'reconnect';

  let cases = CASES;
  let storedCall = null;
  let caller = null;

  if (db.databaseEnabled()) {
    try {
      const dbCases = await db.getCases();
      if (dbCases.length) cases = dbCases;
      caller = await db.getCallerByPhone(phone);
      storedCall = await db.getCall(callSid);
    } catch (err) {
      console.error('[relay] database unavailable, using the built-in case deck:', err.message);
    }
  }

  if (!caller) {
    caller = { id: null, phone, name: null, solvedCaseIds: [], notes: [], callCount: 0 };
  }
  session.caller = caller;
  session.allCases = [...cases].sort((a, b) => a.sortOrder - b.sortOrder);

  if (storedCall && Array.isArray(storedCall.turns) && storedCall.turns.length) {
    session.turns = storedCall.turns;
  } else if (greeting) {
    session.turns = [{ role: 'assistant', text: greeting, at: new Date().toISOString() }];
  } else {
    session.turns = [];
  }

  let caseFile = storedCall?.caseId ? session.allCases.find((c) => c.id === storedCall.caseId) : null;
  if (!caseFile) caseFile = pickCaseForCaller(session.allCases, caller);
  if (!caseFile) caseFile = session.allCases[0];

  session.caseFile = caseFile;
  session.startedCaseId = caseFile?.id || null;
  session.allSolved = allSolvedFor(session.allCases, caller);
  session.caseFresh = session.turns.length <= 1;
  session.caseNonce = 0;
  session.ready = true;

  console.log(
    `[relay] ${callSid}: ${reconnecting ? 'reconnected' : 'ready'} · case=${caseFile?.id} · caller=${db.maskPhone(phone)} · turns=${session.turns.length}`,
  );
  scheduleSilence(session, 'nudge');
}

async function onPrompt(session, text) {
  if (!session.ready) {
    // setup is queued ahead of prompts, so this should not happen
    return;
  }

  const now = new Date().toISOString();
  session.turns.push({ role: 'user', text, at: now });
  await persist(session);

  const controller = new AbortController();
  session.abort = controller;

  const freshAtStart = session.caseFresh;
  const nonceAtStart = session.caseNonce;
  let spoken = '';

  const onText = (chunk) => {
    if (controller.signal.aborted || session.closed) return;
    spoken += chunk;
    send(session, { type: 'text', token: chunk, last: false, preemptible: true });
  };

  try {
    const result = await runTurn({ session, onText, signal: controller.signal });

    if (controller.signal.aborted || session.closed) {
      // Interrupted or disconnected: keep what was actually spoken.
      if (spoken.trim()) {
        session.turns.push({
          role: 'assistant',
          text: `${spoken.trim()}…`,
          at: new Date().toISOString(),
          interrupted: true,
        });
        await persist(session);
      }
      return;
    }

    const reply = (result.text || spoken).trim();
    session.turns.push({ role: 'assistant', text: reply, at: new Date().toISOString() });

    // A fresh case is only "fresh" for the reply that introduces it.
    if (freshAtStart && session.caseFresh && session.caseNonce === nonceAtStart) {
      session.caseFresh = false;
    }

    await persist(session);

    // Final token closes the talk cycle so Twilio knows the reply is complete.
    send(session, { type: 'text', token: ' ', last: true, preemptible: true });
    scheduleSilence(session, 'nudge');
  } catch (err) {
    if (controller.signal.aborted) {
      if (spoken.trim()) {
        session.turns.push({
          role: 'assistant',
          text: `${spoken.trim()}…`,
          at: new Date().toISOString(),
          interrupted: true,
        });
        await persist(session);
      }
      return;
    }

    console.error(`[relay] ${session.callSid}: turn failed:`, err?.message || err);
    if (!controller.signal.aborted && !session.closed) {
      session.turns.push({ role: 'assistant', text: APPOLOGY_LINE, at: new Date().toISOString() });
      send(session, { type: 'text', token: APPOLOGY_LINE, last: true, preemptible: true });
      persist(session);
      scheduleSilence(session, 'nudge');
    }
  } finally {
    if (session.abort === controller) session.abort = null;
  }
}
