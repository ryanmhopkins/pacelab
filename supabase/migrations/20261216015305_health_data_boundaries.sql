-- Check and enforce ownership at the relationship level, including writes via the Data API.
alter table public.workout_groups
  add constraint workout_groups_owner_id_key unique (user_id, id);
alter table public.raw_activities
  add constraint raw_activities_owner_id_key unique (user_id, id);

create index if not exists raw_activities_owner_group_idx
  on public.raw_activities(user_id, workout_group_id);
create index if not exists planned_workouts_owner_completed_idx
  on public.planned_workouts(user_id, completed_group_id)
  where completed_group_id is not null;

alter table public.raw_activities
  drop constraint raw_activities_workout_group_id_fkey,
  add constraint raw_activities_workout_group_id_fkey
    foreign key (user_id, workout_group_id) references public.workout_groups(user_id, id) on delete cascade;

alter table public.planned_workouts
  drop constraint planned_workouts_completed_group_id_fkey,
  add constraint planned_workouts_completed_group_id_fkey
    foreign key (user_id, completed_group_id) references public.workout_groups(user_id, id)
    on delete set null (completed_group_id);

alter table public.activity_samples
  drop constraint activity_samples_activity_id_fkey,
  add constraint activity_samples_activity_id_fkey
    foreign key (user_id, activity_id) references public.raw_activities(user_id, id) on delete cascade;

-- Provider identities and secrets belong to the backend. Expose only account-owned status.
revoke all on table public.connected_devices from public, anon, authenticated;
grant select (id, user_id, provider, status, last_synced_at)
  on table public.connected_devices to authenticated;
alter policy own_devices on public.connected_devices to authenticated;
alter policy own_raw on public.raw_activities to authenticated;
alter policy own_groups on public.workout_groups to authenticated;
alter policy own_plans on public.planned_workouts to authenticated;
alter policy own_profile on public.profiles to authenticated;

-- Keep the existing import transaction behind a validating, invoker-mode REST entry point.
create schema if not exists pacelab_private;
revoke all on schema pacelab_private from public, anon, authenticated;
grant usage on schema pacelab_private to authenticated;

alter function public.import_workout(jsonb, text, text) set schema pacelab_private;
alter function pacelab_private.import_workout(jsonb, text, text) set search_path = pg_catalog;

create function public.import_workout(p jsonb, file_key text, file_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if file_hash is null or file_hash !~ '^[0-9a-f]{64}$'
    or file_key is null
    or file_key not in (
      owner_id::text || '/' || file_hash || '.fit',
      owner_id::text || '/' || file_hash || '.gpx',
      owner_id::text || '/' || file_hash || '.tcx'
    ) then
    raise invalid_parameter_value using message = 'Invalid import identity';
  end if;

  if not exists (
    select 1 from storage.objects as object
    where object.bucket_id = 'raw-workouts' and object.name = file_key
  ) then
    raise invalid_parameter_value using message = 'Workout file is missing';
  end if;

  if jsonb_typeof(p->'samples') is distinct from 'array'
    or jsonb_typeof(p->'clean') is distinct from 'array'
    or jsonb_typeof(p->'flags') is distinct from 'array' then
    raise invalid_parameter_value using message = 'Invalid activity data';
  end if;

  if jsonb_array_length(p->'samples') not between 2 and 50000
    or jsonb_array_length(p->'clean') <> jsonb_array_length(p->'samples')
    or coalesce((p->>'duration_sec')::integer, 0) not between 1 and 86400 then
    raise invalid_parameter_value using message = 'Invalid activity dimensions';
  end if;

  return pacelab_private.import_workout(p, file_key, file_hash);
end;
$$;

revoke all on function public.import_workout(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.import_workout(jsonb, text, text) to authenticated;
notify pgrst, 'reload schema';
