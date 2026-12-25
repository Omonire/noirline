import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, originForRequest } from './config.js';
import { buildRelayTwiml, getTwilioClient, verifyWebhook } from './twilio.js';
import * as db from './db.js';
import { CASES } from './cases.js';
import { greetingFor, publicCase, sortedCases, allSolvedFor, pickCaseForCaller } from './game.js';
import { runTurn } from './agent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const app = express();
app.disable('x-powered-by');

/**
 * On Vercel, vercel.json rewrites /api/:path* to /api?__path=:path* so one
 * function (api/index.js) serves every API route. This puts the real path
 * back before Express routes on it. When Vercel passes the original path
 * through instead, the middleware does nothing.
 */
app.use((req, res, next) => {
  const rawUrl = req.url || '/';
  const queryIndex = rawUrl.indexOf('?');
  const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  const params = new URLSearchParams(queryIndex === -1 ? '' : rawUrl.slice(queryIndex + 1));

  if (params.has('__path')) {
    const inner = (params.get('__path') || '').replace(/^\/+/, '');
    params.delete('__path');
    const query = params.toString();
    req.url = `/api/${inner}${query ? `?${query}` : ''}`;
  } else if (/^\/api\/?$/.test(pathname) || /^\/api\/index\/?$/.test(pathname)) {
    const matched = req.headers['x-matched-path'];
    if (typeof matched === 'string' && matched.startsWith('/api/') && !/^\/api\/index\/?$/.test(matched)) {
      req.url = matched + (queryIndex === -1 ? '' : rawUrl.slice(queryIndex));
    }
  }
  next();
});

const formParser = express.urlencoded({ extended: false });

// ---- Health --------------------------------------------------------------

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    database: db.databaseEnabled(),
    llm: Boolean(config.openaiApiKey),
    twilioAuth: Boolean(config.twilioAuthToken),
    twilioApiKey: Boolean(getTwilioClient()),
  });
});

// ---- Twilio: voice webhook (returns TwiML) --------------------------------

app.post('/api/voice', formParser, async (req, res) => {
  const origin = originForRequest(req);
  if (!verifyWebhook(req, `${origin}/api/voice`)) {
    res.status(403).type('text/plain').send('Invalid Twilio signature');
    return;
  }

  const callSid = String(req.body.CallSid || req.body.callSid || '');
  const from = String(req.body.From || req.body.from || req.body.Caller || '');
  let greeting = 'Marlowe Vance, private eye. You have reached the night line. What have you got for me?';

  try {
    if (db.databaseEnabled() && callSid && from) {
      let cases = CASES;
      try {
        const dbCases = await db.getCases();
        if (dbCases.length) cases = dbCases;
      } catch (err) {
        console.error('[voice] could not read cases from Neon:', err.message);
      }

      let caller = null;
      try {
        caller = await db.getOrCreateCaller(from);
      } catch (err) {
        console.error('[voice] could not load caller from Neon:', err.message);
      }

      if (caller) {
        const ordered = sortedCases(cases);
        const caseFile = pickCaseForCaller(ordered, caller);
        const allSolved = allSolvedFor(ordered, caller);
        greeting = greetingFor({ caller, allSolved });
        if (caseFile) {
          try {
            await db.startCall({ callSid, phone: from, caseId: caseFile.id, greeting });
          } catch (err) {
            console.error('[voice] could not record call start:', err.message);
          }
        }
      }
    }
  } catch (err) {
    console.error('[voice] unexpected setup error:', err.message);
  }

  console.log(`[voice] TwiML for ${callSid || 'unknown call'} from ${from ? db.maskPhone(from) : 'unknown'}`);
  res.type('text/xml').send(buildRelayTwiml(req, { greeting }));
});

// ---- Twilio: Connect action (called when the relay session ends) ----------

app.post('/api/connect-action', formParser, async (req, res) => {
  const origin = originForRequest(req);
  if (!verifyWebhook(req, `${origin}/api/connect-action`)) {
    res.status(403).type('text/plain').send('Invalid Twilio signature');
    return;
  }
  const callSid = String(req.body.CallSid || req.body.callSid || '');
  if (callSid && db.databaseEnabled()) {
    try {
      await db.finishCall(callSid);
    } catch (err) {
      console.error('[connect-action] could not close call:', err.message);
    }
  }
  res.type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response/>');
});

// ---- Browser detective demo (no Twilio required) --------------------------

app.post('/api/demo-chat', express.json({ limit: '24kb' }), async (req, res) => {
  if (!config.openaiApiKey) { res.status(503).json({ ok: false, error: 'The detective is offline: configure OPENAI_API_KEY first.' }); return; }
  const message = String(req.body?.message || '').trim().slice(0, 1000);
  if (!message) { res.status(400).json({ ok: false, error: 'Write a message before sending it.' }); return; }
  try {
    let cases = CASES;
    if (db.databaseEnabled()) { try { const stored = await db.getCases(); if (stored.length) cases = stored; } catch (err) { console.warn('[demo-chat] using built-in cases:', err.message); } }
    const ordered = sortedCases(cases);
    const validIds = new Set(ordered.map((item) => item.id));
    const incoming = req.body?.session || {};
    const solvedCaseIds = Array.isArray(incoming.caller?.solvedCaseIds) ? incoming.caller.solvedCaseIds.filter((id) => validIds.has(id)).slice(0, ordered.length) : [];
    const caller = { id: null, phone: 'browser-demo', name: String(incoming.caller?.name || '').trim().replace(/\\s+/g, ' ').slice(0, 60) || null, solvedCaseIds, notes: Array.isArray(incoming.caller?.notes) ? incoming.caller.notes.slice(-6) : [], callCount: 0 };
    const caseFile = ordered.find((item) => item.id === incoming.caseId) || pickCaseForCaller(ordered, caller) || ordered[0];
    const turns = Array.isArray(incoming.turns) ? incoming.turns.filter((turn) => ['user', 'assistant'].includes(turn?.role)).slice(-18).map((turn) => ({ role: turn.role, text: String(turn.text || '').slice(0, 1500), at: turn.at || new Date().toISOString() })) : [];
    const session = { turns, caller, allCases: ordered, caseFile, allSolved: allSolvedFor(ordered, caller), caseFresh: incoming.caseFresh !== false, caseNonce: Number.isInteger(incoming.caseNonce) ? incoming.caseNonce : 0, callSid: null };
    session.turns.push({ role: 'user', text: message, at: new Date().toISOString() });
    const freshAtStart = session.caseFresh, nonceAtStart = session.caseNonce;
    const result = await runTurn({ session, onText: () => {} });
    if (freshAtStart && session.caseFresh && session.caseNonce === nonceAtStart) session.caseFresh = false;
    session.turns.push({ role: 'assistant', text: result.text, at: new Date().toISOString() });
    res.json({ ok: true, reply: result.text, turns: session.turns, caller: { name: session.caller.name, solvedCaseIds: session.caller.solvedCaseIds, notes: session.caller.notes }, caseId: session.caseFile?.id || null, case: session.caseFile ? { id: session.caseFile.id, title: session.caseFile.title, year: session.caseFile.year, location: session.caseFile.location, mission: session.caseFile.mission } : null, caseFresh: session.caseFresh, caseNonce: session.caseNonce, allSolved: session.allSolved });
  } catch (err) { console.error('[demo-chat] turn failed:', err?.message || err); res.status(502).json({ ok: false, error: 'Marlowe could not get a clear line. Try that message again.' }); }
});

// ---- Dashboard ------------------------------------------------------------

app.get('/api/dashboard', async (req, res) => {
  const payload = {
    ok: true,
    database: db.databaseEnabled(),
    llm: Boolean(config.openaiApiKey),
    twilioAuth: Boolean(config.twilioAuthToken),
    phoneNumber: config.demoPhoneNumber || null,
    generatedAt: new Date().toISOString(),
    warning: null,
    cases: sortedCases(CASES).map((caseFile) => publicCase(caseFile)),
    stats: { totalCalls: 0, solvedCalls: 0, callers: 0, liveCalls: 0 },
    calls: [],
    callers: [],
  };

  if (!db.databaseEnabled()) {
    payload.warning =
      'DATABASE_URL is not set. The case deck is shown from the built-in seed. Add the variable to save callers, transcripts and solved cases.';
    res.json(payload);
    return;
  }

  try {
    const data = await db.getDashboardData();
    payload.cases = (data.cases.length ? orderedByDeck(data.cases) : sortedCases(CASES)).map((caseFile) =>
      publicCase(caseFile, data.stats.caseStats[caseFile.id]),
    );
    payload.stats = {
      totalCalls: data.stats.totalCalls,
      solvedCalls: data.stats.solvedCalls,
      callers: data.stats.callers,
      liveCalls: data.stats.liveCalls,
    };
    payload.calls = data.calls.map((call) => ({
      id: call.callSid,
      caller: db.maskPhone(call.phone),
      callerName: call.callerName,
      caseId: call.caseId,
      caseTitle: (payload.cases.find((c) => c.id === call.caseId) || {}).title || 'Night line',
      status: call.status,
      solved: call.solved,
      live: call.live,
      startedAt: call.startedAt,
      endedAt: call.endedAt,
      turns: call.turns,
    }));
    payload.callers = data.callers.map((caller) => ({
      name: caller.name,
      phone: db.maskPhone(caller.phone),
      callCount: caller.callCount,
      solvedCaseIds: caller.solvedCaseIds,
      solvedTitles: caller.solvedCaseIds
        .map((id) => (payload.cases.find((c) => c.id === id) || {}).title)
        .filter(Boolean),
      lastCallAt: caller.lastCallAt,
    }));
  } catch (err) {
    console.error('[dashboard] database error:', err.message);
    payload.warning =
      'Neon is connected but the Noirline tables are not ready. Run "npm run db:setup" against this database, then refresh.';
  }

  res.json(payload);
});

function orderedByDeck(cases) {
  return sortedCases(cases.length ? cases : CASES);
}

// ---- Static front end for `npm start` (local production preview) ---------
// On Vercel the CDN serves dist/ and vercel.json handles the SPA fallback.

const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false }));
  app.get(/^(?!\/api(?:\/|$)).*/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, error: 'Not found' });
});

// Keep errors inside Express so the function stays predictable on Vercel.
app.use((err, req, res, next) => {
  console.error('[app] unhandled error:', err?.message || err);
  if (res.headersSent) {
    next(err);
    return;
  }
  res.status(500).json({ ok: false, error: 'Internal server error' });
});
