-- Run once on the dedicated golf Postgres database. Never expose this schema via a Data API.
create schema if not exists golf;
revoke all on schema golf from public;
create table if not exists golf.players (
  id uuid primary key default gen_random_uuid(),
  username text not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  password_hash text not null,
  created timestamptz not null default now()
);
create unique index if not exists unique_player on golf.players(lower(username));
create table if not exists golf.sessions (
  token text primary key,
  player uuid not null references golf.players on delete cascade,
  expires timestamptz not null default now()+interval '30 days'
);
create table if not exists golf.limits (
  key text primary key, attempts integer not null, expires timestamptz not null
);
create table if not exists golf.rounds (
  id uuid primary key default gen_random_uuid(),
  player uuid not null references golf.players on delete cascade,
  card jsonb not null default '{}',
  revision integer not null default 0,
  updated timestamptz not null default now(),
  status text not null default 'playing' check(status in ('playing','finished','abandoned')),
  total integer,
  check ((status='finished')=(total is not null))
);
-- Existing rounds were all played on Augusta. This upgrade also runs on a fresh database.
begin;
alter table golf.rounds add column if not exists course text not null default 'augusta';
-- ADD COLUMN IF NOT EXISTS leaves the original two-course check in place.
alter table golf.rounds drop constraint if exists rounds_course_check;
alter table golf.rounds add constraint rounds_course_check
  check(course in ('augusta','alpine','kuroshio'));
alter table golf.rounds drop constraint if exists rounds_total_check;
alter table golf.rounds add constraint rounds_total_check
  check(total >= case course when 'alpine' then 1 else 18 end);
create unique index if not exists active_course_round on golf.rounds(player,course) where status='playing';
create index if not exists best_course_finish on golf.rounds(course,player,total,updated) where status='finished';
drop index if exists golf.active_round;
drop index if exists golf.best_finished;
commit;
create table if not exists golf.shots (
  round_id uuid not null references golf.rounds on delete cascade,
  revision integer not null,
  hole integer not null check(hole between 1 and 18),
  swing jsonb not null, result jsonb not null,
  created timestamptz not null default now(),
  primary key(round_id,revision)
);
