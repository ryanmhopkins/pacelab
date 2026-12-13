-- pacelab MVP — Supabase PostgreSQL Schema & Row-Level Security
create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  unit_system text not null default 'imperial' check (unit_system in ('imperial', 'metric')),
  overlap_resolution_mode text not null default 'ask' check (overlap_resolution_mode in ('auto', 'ask')),
  device_priority_order text[] not null default array['garmin','coros','apple_health','suunto','zepp','fitbit'],
  per_sport_overrides jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.connected_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('garmin','fitbit','apple_health','coros','suunto','zepp')),
  external_user_id text,
  access_token_enc text,
  refresh_token_enc text,
  token_expires_at timestamptz,
  status text not null default 'connected',
  last_synced_at timestamptz,
  unique (user_id, provider)
);

create table if not exists public.workout_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  sport_slug text not null,
  sport_category text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  primary_activity_id uuid,
  resolved boolean not null default true,
  rpe smallint check (rpe between 1 and 10),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.raw_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workout_group_id uuid not null references public.workout_groups(id) on delete cascade,
  provider text not null,
  external_id text not null,
  device_model text,
  sport_slug text not null,
  sport_category text not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_sec integer not null,
  distance_meters double precision,
  avg_hr_bpm smallint,
  max_hr_bpm smallint,
  calories_kcal integer,
  elevation_gain_meters double precision,
  avg_cadence integer,
  avg_power_watts integer,
  has_gps boolean not null default false,
  fit_file_path text,
  raw_payload jsonb not null default '{}'::jsonb,
  unique (user_id, provider, external_id)
);

create table if not exists public.planned_workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  planned_date date not null,
  sport_slug text not null,
  sport_category text not null,
  title text not null,
  target_duration_min integer,
  target_distance_meters double precision,
  notes text,
  completed_group_id uuid references public.workout_groups(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.connected_devices enable row level security;
alter table public.workout_groups enable row level security;
alter table public.raw_activities enable row level security;
alter table public.planned_workouts enable row level security;

create policy "own_profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own_devices" on public.connected_devices for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_groups" on public.workout_groups for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_raw" on public.raw_activities for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own_plans" on public.planned_workouts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
