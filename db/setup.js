// Creates the public.noirline_* tables and seeds the case deck.
// Usage: npm run db:setup   (reads DATABASE_URL from .env or the environment)
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import 'dotenv/config';
import { CASES } from '../server/cases.js';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.error('Missing DATABASE_URL. Add it to .env (local) or your environment, then run "npm run db:setup" again.');
  process.exit(1);
}

const sql = neon(url);

try {
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  const statements = schema
    .replace(/--[^\n]*/g, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await sql.query(statement, []);
  }
  console.log(`Schema ready: ${statements.length} statements ran.`);

  for (const caseFile of CASES) {
    await sql`
      insert into public.noirline_cases
        (id, sort_order, title, year, location, client, mission, stolen, summary, suspects, clues, culprit_id, verdict)
      values
        (${caseFile.id}, ${caseFile.sortOrder}, ${caseFile.title}, ${caseFile.year}, ${caseFile.location},
         ${caseFile.client}, ${caseFile.mission}, ${caseFile.stolen}, ${caseFile.summary},
         ${JSON.stringify(caseFile.suspects)}::jsonb, ${JSON.stringify(caseFile.clues)}::jsonb,
         ${caseFile.culpritId}, ${caseFile.verdict})
      on conflict (id) do update set
        sort_order = excluded.sort_order,
        title = excluded.title,
        year = excluded.year,
        location = excluded.location,
        client = excluded.client,
        mission = excluded.mission,
        stolen = excluded.stolen,
        summary = excluded.summary,
        suspects = excluded.suspects,
        clues = excluded.clues,
        culprit_id = excluded.culprit_id,
        verdict = excluded.verdict`;
  }

  const counts = await sql`
    select
      (select count(*) from public.noirline_cases)::int as cases,
      (select count(*) from public.noirline_callers)::int as callers,
      (select count(*) from public.noirline_calls)::int as calls`;
  console.log('Seeded cases:', CASES.map((c) => c.id).join(', '));
  console.log('Database now holds:', counts[0]);
  console.log('Done. Start the app with "npm run dev", or deploy to Vercel.');
  process.exit(0);
} catch (err) {
  console.error('Database setup failed:', err.message);
  process.exit(1);
}
