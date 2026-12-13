create table public.wellness_observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  external_id text not null,
  kind text not null check (kind in ('steps','sleep','vo2max')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  value double precision not null check (value >= 0 and value < 'Infinity'::double precision),
  granularity text not null check (granularity in ('interval','daily','point')),
  sport text not null default 'general',
  raw_payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(user_id, provider, kind, external_id),
  check (ended_at >= started_at),
  check (kind <> 'steps' or (ended_at > started_at and granularity in ('interval','daily'))),
  check (kind <> 'sleep' or (ended_at > started_at and value <= extract(epoch from (ended_at-started_at))/60))
);
comment on column public.wellness_observations.value is 'steps count, sleep minutes asleep, or vendor VO2 max in ml/kg/min. Sleep sessions must exclude awake time.';
create index wellness_user_time on public.wellness_observations(user_id, started_at, ended_at);

create table public.dashboard_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.wellness_observations enable row level security;
alter table public.dashboard_preferences enable row level security;
create policy own_wellness on public.wellness_observations for select to authenticated using (auth.uid() = user_id);
create policy own_dashboard on public.dashboard_preferences for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select on public.wellness_observations to authenticated;
grant select, insert, update, delete on public.dashboard_preferences to authenticated;
-- Vendor ingestion writes wellness rows using a server-only service role after resolving the owner.
