create extension if not exists pgcrypto;

create table if not exists workspace_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  password_hash text not null,
  created_at timestamptz not null default now()
);
alter table workspace_users add column if not exists session_version integer not null default 1;

create table if not exists workspace_time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references workspace_users(id) on delete cascade,
  project_name text not null,
  task text not null default '',
  entry_date date not null,
  start_time time not null,
  end_time time not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists workspace_time_entries_user_date_idx
  on workspace_time_entries (user_id, entry_date desc, start_time desc);

create table if not exists workspace_active_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references workspace_users(id) on delete cascade,
  project_name text not null,
  task text not null default '',
  started_at timestamptz not null default now(),
  timezone text not null default 'Europe/Berlin',
  created_at timestamptz not null default now()
);

create table if not exists workspace_todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references workspace_users(id) on delete cascade,
  text text not null,
  project_name text not null default '',
  done boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  done_at timestamptz
);

create index if not exists workspace_todos_user_idx
  on workspace_todos (user_id, sort_order asc, created_at desc);

alter table workspace_todos add column if not exists due_date date;
alter table workspace_todos add column if not exists pinned boolean not null default false;
alter table workspace_todos add column if not exists notes text not null default '';

create table if not exists workspace_todo_subtasks (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references workspace_todos(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists workspace_todo_subtasks_todo_idx
  on workspace_todo_subtasks (todo_id, sort_order asc, created_at asc);

create table if not exists workspace_finance_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references workspace_users(id) on delete cascade,
  source text not null default 'bank',
  source_reference text not null,
  booked_on date not null,
  merchant text not null,
  description text not null default '',
  amount_cents integer not null,
  currency text not null default 'EUR',
  category text not null default 'Other',
  provider text not null default 'bank',
  created_at timestamptz not null default now(),
  unique (user_id, source, source_reference)
);

create index if not exists workspace_finance_transactions_user_date_idx
  on workspace_finance_transactions (user_id, booked_on desc, id);

create index if not exists workspace_finance_transactions_user_category_idx
  on workspace_finance_transactions (user_id, category, booked_on desc);

create table if not exists workspace_finance_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references workspace_users(id) on delete cascade,
  merchant_key text not null,
  name text not null,
  amount_cents integer not null,
  cadence text not null default 'monthly',
  last_charge_on date not null,
  next_charge_on date,
  status text not null default 'active',
  confidence text not null default 'medium',
  occurrences integer not null default 0,
  category text not null default 'Subscriptions',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, merchant_key),
  check (status in ('active', 'paused', 'cancelled')),
  check (confidence in ('high', 'medium', 'low'))
);

create index if not exists workspace_finance_subscriptions_user_status_idx
  on workspace_finance_subscriptions (user_id, status, next_charge_on);

create table if not exists workspace_finance_monthly_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references workspace_users(id) on delete cascade,
  name text not null,
  amount_cents integer not null,
  category text not null default 'Other',
  due_day integer,
  active boolean not null default true,
  note text not null default '',
  import_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_cents >= 0),
  check (due_day is null or (due_day between 1 and 31))
);

create unique index if not exists workspace_finance_monthly_expenses_import_idx
  on workspace_finance_monthly_expenses (user_id, import_key)
  where import_key is not null;

create table if not exists workspace_movie_states (
  user_id uuid not null references workspace_users(id) on delete cascade,
  movie_key text not null,
  state text not null,
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, movie_key),
  check (state in ('watchlist', 'seen', 'dismissed'))
);

create index if not exists workspace_movie_states_user_state_idx
  on workspace_movie_states (user_id, state, updated_at desc);

create table if not exists workspace_route_states (
  user_id uuid not null references workspace_users(id) on delete cascade,
  route_id text not null,
  saved boolean not null default false,
  ridden boolean not null default false,
  rating smallint,
  traffic text,
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, route_id),
  check (rating is null or rating between 1 and 5),
  check (traffic is null or traffic in ('peaceful', 'mixed', 'busy'))
);

create index if not exists workspace_route_states_user_idx
  on workspace_route_states (user_id, saved desc, ridden desc, updated_at desc);

create table if not exists workspace_wow_state (
  user_id uuid primary key references workspace_users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists workspace_login_attempts (
  bucket_key text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists workspace_login_attempts_cleanup_idx
  on workspace_login_attempts (updated_at);

-- Stadium Drift 2 office leaderboard (hidden page, no workspace auth).
create table if not exists drift_runs (
  id uuid primary key default gen_random_uuid(),
  driver text not null,
  car_id text not null,
  score integer not null,
  best_lap integer,
  note text not null default '',
  shot_data bytea,
  shot_mime text,
  created_at timestamptz not null default now(),
  check (char_length(driver) between 1 and 24),
  check (score >= 0 and score <= 10000000),
  check (best_lap is null or (best_lap >= 0 and best_lap <= 10000000)),
  check (char_length(note) <= 120)
);

create index if not exists drift_runs_score_idx on drift_runs (score desc, created_at asc);
create index if not exists drift_runs_recent_idx on drift_runs (created_at desc);

-- Drift club, second pass: the board started as one track in one mode and now
-- holds any Quick Race event. Stadium Drift 2 stays the house standard.
alter table drift_runs add column if not exists mode text not null default 'drift';
alter table drift_runs add column if not exists track text not null default 'Stadium Drift 2';
alter table drift_runs add column if not exists track_key text not null default 'stadium-drift-2';
-- Timed modes store milliseconds here; drift leaves it null and uses score.
alter table drift_runs add column if not exists time_ms integer;
alter table drift_runs alter column score drop not null;

create index if not exists drift_runs_event_idx on drift_runs (mode, track_key);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'drift_runs_mode_check') then
    alter table drift_runs add constraint drift_runs_mode_check
      check (mode in ('drift', 'circuit', 'sprint', 'street-x', 'drag'));
  end if;

  -- A run carries points or a time, never both, and which one is decided by
  -- the mode rather than by whoever posted it.
  if not exists (select 1 from pg_constraint where conname = 'drift_runs_value_check') then
    alter table drift_runs add constraint drift_runs_value_check
      check (
        (mode = 'drift' and score is not null and time_ms is null)
        or (mode <> 'drift' and time_ms is not null and score is null)
      );
  end if;

  if not exists (select 1 from pg_constraint where conname = 'drift_runs_time_check') then
    alter table drift_runs add constraint drift_runs_time_check
      check (time_ms is null or (time_ms > 0 and time_ms <= 36000000));
  end if;
end
$$;

-- Geo club: the office league for the GeoGuessr daily challenge (hidden page,
-- no workspace auth). One result per player per day; logging the same day
-- again replaces it, which is how a typo gets fixed.
create table if not exists geo_results (
  id uuid primary key default gen_random_uuid(),
  player text not null,
  player_key text not null,
  played_on date not null,
  total integer not null,
  rounds jsonb not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(player) between 1 and 24),
  check (total between 0 and 25000),
  check (jsonb_typeof(rounds) = 'array' and jsonb_array_length(rounds) = 5),
  check (char_length(note) <= 120),
  unique (player_key, played_on)
);

create index if not exists geo_results_day_idx on geo_results (played_on desc, total desc);
create index if not exists geo_results_recent_idx on geo_results (updated_at desc);
