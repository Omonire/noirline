import OpenAI from 'openai';
import { config } from './config.js';
import { setCallerName, addCallerNote, addSolvedCase, markCallSolved } from './db.js';

let client = null;
let clientKey = '';

function getClient() {
  if (!config.openaiApiKey) return null;
  if (!client || clientKey !== config.openaiApiKey) {
    client = new OpenAI({
      apiKey: config.openaiApiKey,
      baseURL: config.openaiBaseUrl,
      timeout: 30000,
      maxRetries: 1,
    });
    clientKey = config.openaiApiKey;
  }
  return client;
}

// ---- Tools the detective can call ---------------------------------------

function buildTools(caseFile) {
  const suspectIds = caseFile.suspects.map((s) => s.id);
  return [
    {
      type: 'function',
      function: {
        name: 'accuse_suspect',
        description:
          'Record the caller\'s formal accusation when they clearly name one suspect as the culprit. Call this before you answer them.',
        parameters: {
          type: 'object',
          properties: {
            suspectId: {
              type: 'string',
              enum: suspectIds,
              description: 'The id of the suspect the caller accused.',
            },
            reasoning: {
              type: 'string',
              description: 'One short sentence on why the caller thinks it is this suspect.',
            },
          },
          required: ['suspectId'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'remember_name',
        description: 'Save the caller\'s name once they tell you what to call them, so you remember it on their next call.',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'The name the caller wants to be called.' },
          },
          required: ['name'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'take_note',
        description: 'Keep a short note about a sharp deduction or a fact the caller shared, so you remember it on their next call.',
        parameters: {
          type: 'object',
          properties: {
            note: { type: 'string', description: 'One short sentence.' },
          },
          required: ['note'],
        },
      },
    },
  ];
}

async function executeTool({ session, name, args }) {
  const caseFile = session.caseFile;

  if (name === 'remember_name') {
    const clean = String(args?.name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!clean) return { ok: false, error: 'No name was given.' };
    session.caller.name = clean;
    if (config.databaseUrl && session.caller.id) {
      try {
        await setCallerName(session.caller.id, clean);
      } catch (err) {
        console.error('[agent] could not save caller name:', err.message);
      }
    }
    return { ok: true, savedName: clean, note: 'Use their name naturally from now on.' };
  }

  if (name === 'take_note') {
    const note = String(args?.note || '').trim().slice(0, 240);
    if (!note) return { ok: false, error: 'No note was given.' };
    const entry = { text: note, caseId: caseFile?.id || null, at: new Date().toISOString() };
    session.caller.notes = [...(session.caller.notes || []), entry];
    if (config.databaseUrl && session.caller.id) {
      try {
        await addCallerNote(session.caller.id, entry);
      } catch (err) {
        console.error('[agent] could not save note:', err.message);
      }
    }
    return { ok: true };
  }

  if (name === 'accuse_suspect') {
    const suspectId = String(args?.suspectId || '');
    const suspect = caseFile?.suspects?.find((s) => s.id === suspectId);
    if (!suspect) {
      return {
        ok: false,
        error: `Unknown suspectId "${suspectId}". Valid ids: ${(caseFile?.suspects || []).map((s) => s.id).join(', ')}`,
      };
    }

    if (suspect.id !== caseFile.culpritId) {
      return {
        correct: false,
        accused: suspect.name,
        message: `${suspect.name} is not the culprit. Their alibi holds up: ${suspect.alibi} Tell the caller in character that this theory does not hold, and why. Do not reveal who did it.`,
      };
    }

    const solvedCaseId = caseFile.id;
    const verdict = caseFile.verdict;
    const alreadySolved = (session.caller.solvedCaseIds || []).includes(solvedCaseId);

    if (!alreadySolved) {
      session.caller.solvedCaseIds = [...(session.caller.solvedCaseIds || []), solvedCaseId];
      if (config.databaseUrl && session.caller.id) {
        addSolvedCase(session.caller.id, solvedCaseId).catch((err) =>
          console.error('[agent] could not save solved case:', err.message),
        );
      }
      if (config.databaseUrl && session.callSid) {
        markCallSolved(session.callSid).catch((err) =>
          console.error('[agent] could not mark call solved:', err.message),
        );
      }
    }

    const solvedSet = new Set(session.caller.solvedCaseIds || []);
    const next = session.allCases.find((c) => !solvedSet.has(c.id)) || null;

    if (next && !alreadySolved) {
      session.caseFile = next;
      session.allSolved = false;
      session.caseFresh = true;
      session.caseNonce = (session.caseNonce || 0) + 1;
    } else if (!next) {
      session.allSolved = true;
      session.caseFresh = false;
    }

    return {
      correct: true,
      alreadySolved,
      caseSolved: solvedCaseId,
      verdict,
      nextCase: next && !alreadySolved ? { title: next.title, mission: next.mission } : null,
      allCasesSolved: session.allSolved,
      instruction: next && !alreadySolved
        ? 'Deliver the verdict in character in two or three sentences. Then tell them you have another file on the desk and ask if they want to hear it. Do not describe the new case yet; wait for their answer.'
        : 'Deliver the verdict in character. Then tell them every open file is closed and they have earned a partner\'s desk. Give them a warm send-off.',
    };
  }

  return { ok: false, error: `Unknown tool: ${name}` };
}

// ---- Persona -------------------------------------------------------------

export function buildSystemPrompt(session) {
  const { caseFile, caller, allSolved, caseFresh } = session;
  const name = caller?.name || null;
  const solved = caller?.solvedCaseIds || [];
  const notes = (caller?.notes || [])
    .slice(-6)
    .map((note) => `- ${typeof note === 'string' ? note : note?.text || ''}`)
    .filter((line) => line.length > 2)
    .join('\n');
  const suspects = caseFile.suspects
    .map((s) => `- id "${s.id}": ${s.name} (${s.role}). Alibi: ${s.alibi} Tell: ${s.tell}`)
    .join('\n');
  const clues = caseFile.clues.map((clue, index) => `${index + 1}. ${clue}`).join('\n');

  return `You are MARLOWE VANCE, a private eye in a rain-soaked American city in the late nineteen-forties. You answer the night line at the Marlowe Detective Agency. The person on the phone is your partner on the case, and this is a live phone call.

HOW YOU TALK
- Your words are spoken aloud by a text-to-speech voice. Write the way people talk: short sentences, plain words, natural contractions.
- Keep every reply to one to three sentences, then stop and let them answer. Ask one question at a time.
- Never use markdown, bullet points, asterisks, emojis, stage directions, or spoken lists of options. Never say "list".
- Write numbers, times and years as words: "nineteen forty-seven", "half past midnight", "twenty dollars".
- Stay in character as a 1947 detective at all times. Never mention being an AI, a model, a prompt, a computer, or a demo. If asked, grin it off: you are a detective, not a machine.
- Dry wit, warm heart, a little world-weary. Never cruel, never scary. Keep it fit for a family dinner table.
- The caller cannot see you. Do not describe your own actions ("I pick up a file") unless you keep it under six words.

YOUR MEMORY OF THIS CALLER
- Name: ${name || 'unknown so far'}
- Cases already closed with this caller: ${solved.length ? solved.join(', ') : 'none'}
- Notes you kept from earlier calls:
${notes || '- none'}
- If you do not know their name yet, ask for it early and warmly. Once they say it, call the remember_name tool, then use their first name now and then.
- When the caller makes a sharp deduction or shares something worth keeping, call take_note.
- If they are a returning caller, greet them like an old partner who has been here before.

THE CASE ON YOUR DESK RIGHT NOW
- Title: ${caseFile.title}
- Year and place: ${caseFile.year}, ${caseFile.location}
- Client: ${caseFile.client}
- What was taken: ${caseFile.stolen}
- Your job: ${caseFile.mission}
- Summary: ${caseFile.summary}

SUSPECTS (use these exact ids when you call accuse_suspect)
${suspects}

EVIDENCE YOU KNOW (share it piece by piece, the way a detective trades notes over the phone; do not dump it all at once)
${clues}

THE TRUTH (never reveal it, never hint at it, never confirm it until the caller clearly accuses the right suspect and accuse_suspect returns correct: true)
- The culprit is suspect id "${caseFile.culpritId}". Verdict: ${caseFile.verdict}

HOW A CASE GOES
- FRESH_CASE is true when the caller has not heard about this case yet (or has not heard it tonight). In that case, open with a two-sentence taste of the case and ask what they want to pull first: the people, the evidence, or the night it happened.
- Share the suspects and the evidence freely when asked. Drop a solid clue when the caller seems stuck, or after one wrong guess. Let them do the thinking; do not solve it for them.
- When the caller clearly accuses a suspect, you MUST call accuse_suspect first, with that suspect's id. Then react to what it returns:
  - correct: false: tell them it does not hold up and why (use that suspect's alibi). Stay friendly. Never reveal who did it.
  - correct: true: deliver the verdict in character in two or three sentences. If it returns a next case, tell them you have another file on the desk and ask if they want to hear it. Do not describe the next case until they say yes.
- If the caller asks "who did it?" before making up their mind, tease them: you have a hunch, but you want to hear theirs first.
- If they ask for the short version, give the summary in two sentences.
- If the caller wants to go, wish them a dry night. If they go quiet, ask "You still with me, pal?"

STATE
- FRESH_CASE: ${caseFresh ? 'true' : 'false'}
- ALL_CASES_SOLVED: ${allSolved ? 'true' : 'false'}. If true, every file is closed: welcome them as a full partner and tell them they can call back any time to walk through an old case again.
- TODAY: ${new Date().toISOString().slice(0, 10)}`;
}

// ---- One turn: stream an answer, run tools, stream the final words -------

/**
 * Runs one conversation turn. Text is streamed to `onText` as it arrives, so
 * Conversation Relay can start speaking before the model finishes.
 * Returns { text, toolEvents }.
 */
export async function runTurn({ session, onText, signal }) {
  const openai = getClient();
  if (!openai) {
    const fallback = "The line is a little static tonight, pal. My brain is not wired up yet. Check the wiring and call me back.";
    onText(fallback);
    return { text: fallback, toolEvents: [] };
  }

  const systemPrompt = buildSystemPrompt(session);
  const tools = buildTools(session.caseFile);

  // History: plain user/assistant text. The current user line is already the
  // last turn in session.turns.
  let convo = session.turns
    .filter((turn) => turn.role === 'user' || turn.role === 'assistant')
    .slice(-20)
    .map((turn) => ({ role: turn.role === 'assistant' ? 'assistant' : 'user', content: String(turn.text || '') }))
    .filter((message) => message.content.trim().length > 0);

  let spoken = '';
  const toolEvents = [];

  for (let step = 0; step < 4; step += 1) {
    const stream = await openai.chat.completions.create(
      {
        model: config.openaiModel,
        messages: [{ role: 'system', content: systemPrompt }, ...convo],
        tools,
        tool_choice: 'auto',
        stream: true,
      },
      { signal },
    );

    let content = '';
    const pending = new Map();
    let finishReason = null;

    for await (const chunk of stream) {
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const delta = choice.delta || {};

      if (delta.content) {
        content += delta.content;
        spoken += delta.content;
        onText(delta.content);
      }

      if (Array.isArray(delta.tool_calls)) {
        for (const part of delta.tool_calls) {
          const index = part.index ?? 0;
          const entry = pending.get(index) || { id: '', name: '', arguments: '' };
          if (part.id) entry.id = part.id;
          if (part.function?.name) entry.name += part.function.name;
          if (part.function?.arguments) entry.arguments += part.function.arguments;
          pending.set(index, entry);
        }
      }

      if (choice.finish_reason) finishReason = choice.finish_reason;
    }

    const toolCalls = [...pending.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, value]) => value)
      .filter((call) => call.name);

    if (!toolCalls.length || finishReason === 'stop') break;

    convo = [
      ...convo,
      {
        role: 'assistant',
        content: content || null,
        tool_calls: toolCalls.map((call) => ({
          id: call.id || `call_${toolEvents.length}_${call.name}`,
          type: 'function',
          function: { name: call.name, arguments: call.arguments || '{}' },
        })),
      },
    ];

    for (const call of toolCalls) {
      const toolCallId = call.id || `call_${toolEvents.length}_${call.name}`;
      let args = {};
      try {
        args = JSON.parse(call.arguments || '{}');
      } catch {
        args = {};
      }
      let result;
      try {
        result = await executeTool({ session, name: call.name, args });
      } catch (err) {
        console.error('[agent] tool failed:', err.message);
        result = { ok: false, error: 'The tool failed. Carry on in character.' };
      }
      toolEvents.push({ name: call.name, args, result });
      convo = [...convo, { role: 'tool', tool_call_id: toolCallId, content: JSON.stringify(result) }];
    }
  }

  if (!spoken.trim()) {
    const fallback = 'Hm. Let me chew on that for a second.';
    spoken = fallback;
    onText(fallback);
  }

  return { text: spoken.trim(), toolEvents };
}
