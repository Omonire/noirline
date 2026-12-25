import { neon } from '@neondatabase/serverless';
import { config } from './config.js';

let client = null;

export function databaseEnabled() {
  return Boolean(config.databaseUrl);
}

function sql() {
  if (!client) client = neon(config.databaseUrl);
  return client;
}

const iso = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
};

const parseJson = (value, fallback) => {
  if (value == null) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export function maskPhone(phone) {
  if (!phone) return 'unknown';
  const text = String(phone);
  return text.length <= 4 ? text : `••• ${text.slice(-4)}`;
}

function normalizeCaller(row) {
  if (!row) return null;
  return {
    id: row.id != null ? Number(row.id) : null,
    phone: row.phone,
    name: row.name || null,
    solvedCaseIds: Array.isArray(row.solved_case_ids) ? row.solved_case_ids : [],
    notes: parseJson(row.notes, []),
    callCount: Number(row.call_count || 0),
    lastCallAt: iso(row.last_call_at),
  };
}

function normalizeCase(row) {
  return {
    id: row.id,
    sortOrder: Number(row.sort_order ?? 0),
    title: row.title,
    year: Number(row.year),
    location: row.location,
    client: row.client,
    mission: row.mission,
    stolen: row.stolen,
    summary: row.summary,
    suspects: parseJson(row.suspects, []),
    clues: parseJson(row.clues, []),
    culpritId: row.culprit_id,
    verdict: row.verdict,
  };
}

function normalizeCall(row) {
  if (!row) return null;
  const turns = parseJson(row.turns, []);
  const lastActivity = iso(row.last_activity_at);
  const recentlyActive = lastActivity ? Date.now() - new Date(lastActivity).getTime() < 5 * 60 * 1000 : false;
  return {
    callSid: row.call_sid,
    phone: row.caller_phone,
    callerName: row.caller_name || null,
    caseId: row.case_id || null,
    status: row.status || 'completed',
    solved: Boolean(row.solved),
    live: row.status === 'in_progress' && recentlyActive,
    turns: Array.isArray(turns) ? turns : [],
    startedAt: iso(row.started_at),
    lastActivityAt: lastActivity,
    endedAt: iso(row.ended_at),
  };
}

// ---- Cases ---------------------------------------------------------------

export async function getCases() {
  const rows = await sql()`select * from public.noirline_cases order by sort_order asc`;
  return rows.map(normalizeCase);
}

export async function getCaseById(id) {
  const rows = await sql()`select * from public.noirline_cases where id = ${id} limit 1`;
  return rows[0] ? normalizeCase(rows[0]) : null;
}

// ---- Callers -------------------------------------------------------------

export async function getCallerByPhone(phone) {
  const rows = await sql()`select * from public.noirline_callers where phone = ${phone} limit 1`;
  return normalizeCaller(rows[0]);
}

/** Load the caller, or create them, and count this call. */
export async function getOrCreateCaller(phone) {
  const rows = await sql()`
    insert into public.noirline_callers (phone, call_count, last_call_at)
    values (${phone}, 1, now())
    on conflict (phone) do update
      set call_count = public.noirline_callers.call_count + 1,
          last_call_at = now()
    returning *`;
  return normalizeCaller(rows[0]);
}

export async function setCallerName(callerId, name) {
  await sql()`update public.noirline_callers set name = ${name} where id = ${Number(callerId)}`;
}

export async function addCallerNote(callerId, note) {
  const entry = JSON.stringify([note]);
  await sql()`
    update public.noirline_callers
       set notes = coalesce(notes, '[]'::jsonb) || ${entry}::jsonb
     where id = ${Number(callerId)}`;
}

export async function addSolvedCase(callerId, caseId) {
  await sql()`
    update public.noirline_callers
       set solved_case_ids = case
             when ${caseId} = any(solved_case_ids) then solved_case_ids
             else array_append(solved_case_ids, ${caseId})
           end,
           last_call_at = now()
     where id = ${Number(callerId)}`;
}

// ---- Calls ---------------------------------------------------------------

export async function startCall({ callSid, phone, caseId, greeting }) {
  const turns = [{ role: 'assistant', text: greeting, at: new Date().toISOString() }];
  const rows = await sql()`
    insert into public.noirline_calls (call_sid, caller_phone, case_id, status, turns, last_activity_at)
    values (${callSid}, ${phone}, ${caseId}, 'in_progress', ${JSON.stringify(turns)}::jsonb, now())
    on conflict (call_sid) do update set last_activity_at = now()
    returning *`;
  return normalizeCall(rows[0]);
}

export async function getCall(callSid) {
  const rows = await sql()`select * from public.noirline_calls where call_sid = ${callSid} limit 1`;
  return normalizeCall(rows[0]);
}

/** Upsert the transcript. Works even if the call row was never created (DB was down at pickup). */
export async function saveCallTurns({ callSid, phone, caseId, turns }) {
  await sql()`
    insert into public.noirline_calls (call_sid, caller_phone, case_id, status, turns, last_activity_at)
    values (${callSid}, ${phone || 'unknown'}, ${caseId || null}, 'in_progress', ${JSON.stringify(turns)}::jsonb, now())
    on conflict (call_sid) do update
      set turns = excluded.turns,
          last_activity_at = now()`;
}

export async function markCallSolved(callSid) {
  await sql()`
    update public.noirline_calls
       set solved = true, last_activity_at = now()
     where call_sid = ${callSid}`;
}

export async function finishCall(callSid, status = 'completed') {
  await sql()`
    update public.noirline_calls
       set status = ${status},
           last_activity_at = now(),
           ended_at = coalesce(ended_at, now())
     where call_sid = ${callSid} and status = 'in_progress'`;
}

// ---- Dashboard -----------------------------------------------------------

export async function getDashboardData() {
  const [caseRows, callRows, callerRows, totals, callerTotal, caseStats] = await Promise.all([
    sql()`select * from public.noirline_cases order by sort_order asc`,
    sql()`
      select k.*, c.name as caller_name
        from public.noirline_calls k
        left join public.noirline_callers c on c.phone = k.caller_phone
       order by k.started_at desc
       limit 14`,
    sql()`select * from public.noirline_callers order by last_call_at desc limit 14`,
    sql()`select count(*)::int as total_calls, count(*) filter (where solved)::int as solved_calls from public.noirline_calls`,
    sql()`select count(*)::int as callers from public.noirline_callers`,
    sql()`
      select case_id,
             count(*)::int as played,
             count(*) filter (where solved)::int as solved
        from public.noirline_calls
       group by case_id`,
  ]);

  const statsByCase = {};
  for (const row of caseStats) {
    if (!row.case_id) continue;
    statsByCase[row.case_id] = { played: Number(row.played || 0), solved: Number(row.solved || 0) };
  }

  const cases = caseRows.map(normalizeCase);
  const calls = callRows.map(normalizeCall);
  const callers = callerRows.map(normalizeCaller);

  return {
    cases,
    calls,
    callers,
    stats: {
      totalCalls: Number(totals[0]?.total_calls || 0),
      solvedCalls: Number(totals[0]?.solved_calls || 0),
      callers: Number(callerTotal[0]?.callers || 0),
      liveCalls: calls.filter((call) => call.live).length,
      caseStats: statsByCase,
    },
  };
}
