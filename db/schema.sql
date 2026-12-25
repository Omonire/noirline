-- Noirline schema for the public schema in Neon.
-- Safe to run more than once. `npm run db:setup` runs this and seeds the cases.

create table if not exists public.noirline_cases (
  id text primary key,
  sort_order integer not null default 0,
  title text not null,
  year integer not null,
  location text not null,
  client text not null,
  mission text not null,
  stolen text not null,
  summary text not null,
  suspects jsonb not null default '[]'::jsonb,
  clues jsonb not null default '[]'::jsonb,
  culprit_id text not null,
  verdict text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.noirline_callers (
  id bigserial primary key,
  phone text not null unique,
  name text,
  solved_case_ids text[] not null default '{}',
  notes jsonb not null default '[]'::jsonb,
  call_count integer not null default 0,
  created_at timestamptz not null default now(),
  last_call_at timestamptz not null default now()
);

create table if not exists public.noirline_calls (
  call_sid text primary key,
  caller_phone text not null,
  case_id text,
  status text not null default 'in_progress',
  solved boolean not null default false,
  turns jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz
);

create index if not exists noirline_calls_started_at_idx on public.noirline_calls (started_at desc);
create index if not exists noirline_calls_caller_idx on public.noirline_calls (caller_phone);
create index if not exists noirline_callers_last_call_idx on public.noirline_callers (last_call_at desc);
