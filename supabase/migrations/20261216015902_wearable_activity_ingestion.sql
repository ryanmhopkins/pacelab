-- This mapping is populated only after the provider account has been verified.
create table pacelab_private.wearable_connections (
  integration text not null check (integration in ('terra')),
  provider text not null check (provider in ('garmin','fitbit','apple_health','coros','suunto','zepp')),
  external_user_id text not null check (length(external_user_id) between 1 and 200),
  user_id uuid not null references auth.users(id) on delete cascade,
  revoked_at timestamptz,
  last_synced_at timestamptz,
  primary key (integration, provider, external_user_id)
);
alter table pacelab_private.wearable_connections enable row level security;
grant usage on schema pacelab_private to service_role;
grant select, update on table pacelab_private.wearable_connections to service_role;

create function public.ingest_wearable_activities(
  integration_id text, provider_id text, external_owner text, activities jsonb
)
returns jsonb language plpgsql security invoker
set search_path = ''
as $$
declare
  owner_id uuid;
  activity jsonb;
  item_id text;
  item_title text;
  item_sport text;
  item_category text;
  start_at timestamptz;
  end_at timestamptz;
  duration integer;
  distance double precision;
  group_id uuid;
  activity_id uuid;
  inserted integer := 0;
  updated integer := 0;
  candidates integer := 0;
begin
  select c.user_id into owner_id
    from pacelab_private.wearable_connections c
    where c.integration = integration_id and c.provider = provider_id
      and c.external_user_id = external_owner and c.revoked_at is null
    for update;

  if owner_id is null then return jsonb_build_object('linked', false); end if;
  if jsonb_typeof(activities) is distinct from 'array' then raise invalid_parameter_value; end if;
  if jsonb_array_length(activities) not between 1 and 250 then raise invalid_parameter_value; end if;

  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));

  for activity in select value from jsonb_array_elements(activities)
  loop
    item_id := integration_id || ':' || nullif(btrim(activity->>'externalId'), '');
    item_title := left(coalesce(nullif(btrim(activity->>'title'), ''), 'Workout'), 200);
    item_sport := activity->>'sport';
    item_category := case item_sport when 'strength' then 'strength' when 'hiit' then 'conditioning_hiit'
      when 'yoga' then 'mind_mobility' when 'other' then 'other' else 'cardio_distance' end;
    start_at := (activity->>'startedAt')::timestamptz;
    end_at := (activity->>'endedAt')::timestamptz;
    duration := (activity->>'durationSeconds')::integer;
    distance := (activity->>'distanceMeters')::double precision;

    if item_id is null or length(item_id) > 220
      or item_sport is null or item_sport not in ('running','walking','cycling','swimming','rowing','strength','hiit','yoga','other')
      or start_at is null or end_at is null or not isfinite(start_at) or not isfinite(end_at)
      or end_at <= start_at or end_at - start_at > interval '7 days'
      or duration is null or duration not between 1 and 604800
      or duration > ceil(extract(epoch from end_at - start_at)) + 1
      or (distance is not null and not (distance >= 0 and distance < 'Infinity'::float8)) then
      raise invalid_parameter_value using message = 'Invalid wearable activity';
    end if;

    select a.id, a.workout_group_id into activity_id, group_id from public.raw_activities a
      where a.user_id = owner_id and a.provider = provider_id and a.external_id = item_id;

    if activity_id is null then
      -- Candidates hold both sources for review. A resolved canonical workout is never selected silently.
      select g.id into group_id
      from public.workout_groups g
      join public.raw_activities a on a.id = g.primary_activity_id and a.user_id = g.user_id and a.workout_group_id = g.id
      where g.user_id = owner_id and g.sport_slug = item_sport and item_sport <> 'other'
        and a.provider <> provider_id
        and g.started_at between start_at - interval '2 minutes' and start_at + interval '2 minutes'
        and greatest(0, extract(epoch from least(g.ended_at, end_at) - greatest(g.started_at, start_at)))
          >= 0.90 * greatest(extract(epoch from g.ended_at - g.started_at), extract(epoch from end_at - start_at))
        and not exists (select 1 from public.raw_activities member
          where member.user_id = owner_id and member.workout_group_id = g.id and member.provider = provider_id)
      order by abs(extract(epoch from g.started_at - start_at)), g.id
      limit 1;

      if group_id is null then
        insert into public.workout_groups(user_id,title,sport_slug,sport_category,started_at,ended_at)
          values(owner_id,item_title,item_sport,item_category,start_at,end_at) returning id into group_id;
      else
        update public.workout_groups set resolved = false where id = group_id and user_id = owner_id;
        candidates := candidates + 1;
      end if;

      insert into public.raw_activities(user_id,workout_group_id,provider,external_id,device_model,
        sport_slug,sport_category,started_at,ended_at,duration_sec,distance_meters,avg_hr_bpm,max_hr_bpm,raw_payload)
      values(owner_id,group_id,provider_id,item_id,left(activity->>'deviceModel',120),
        item_sport,item_category,start_at,end_at,duration,distance,
        (activity->>'avgHrBpm')::smallint,(activity->>'maxHrBpm')::smallint,
        jsonb_build_object('integration', integration_id))
      returning id into activity_id;

      update public.workout_groups set primary_activity_id = activity_id
        where id = group_id and user_id = owner_id and primary_activity_id is null;
      inserted := inserted + 1;
    else
      update public.raw_activities
        set started_at = start_at, ended_at = end_at, sport_slug = item_sport, sport_category = item_category,
          duration_sec = duration, distance_meters = distance,
          avg_hr_bpm = (activity->>'avgHrBpm')::smallint, max_hr_bpm = (activity->>'maxHrBpm')::smallint,
          device_model = left(activity->>'deviceModel',120)
        where id = activity_id and user_id = owner_id;

      update public.workout_groups
        set started_at = start_at, ended_at = end_at, sport_slug = item_sport, sport_category = item_category
        where id = group_id and user_id = owner_id and primary_activity_id = activity_id;
      updated := updated + 1;
    end if;
  end loop;

  update pacelab_private.wearable_connections set last_synced_at = now()
    where integration = integration_id and provider = provider_id and external_user_id = external_owner;

  return jsonb_build_object('linked', true, 'inserted', inserted, 'updated', updated, 'duplicateCandidates', candidates);
end;
$$;

revoke all on function public.ingest_wearable_activities(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ingest_wearable_activities(text,text,text,jsonb) to service_role;
notify pgrst, 'reload schema';

-- Keep provider provenance server-owned. Existing account-owned notes and source selection still work.
revoke insert, update, delete on table public.raw_activities from public, anon, authenticated;
revoke insert, update, delete on table public.workout_groups from public, anon, authenticated;
grant update (rpe, notes, primary_activity_id, resolved) on table public.workout_groups to authenticated;

create function pacelab_private.check_workout_primary()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if new.primary_activity_id is not null and not exists (
    select 1 from public.raw_activities activity
      where activity.id = new.primary_activity_id and activity.user_id = new.user_id and activity.workout_group_id = new.id
  ) then
    raise foreign_key_violation using message = 'Primary activity must belong to the workout';
  end if;
  return new;
end;
$$;
revoke all on function pacelab_private.check_workout_primary() from public, anon, authenticated;
create trigger check_workout_primary before insert or update of primary_activity_id, user_id, id
  on public.workout_groups for each row execute function pacelab_private.check_workout_primary();

create function pacelab_private.split_workout_source(group_id uuid, source_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  source public.raw_activities%rowtype;
  original public.workout_groups%rowtype;
  new_group_id uuid;
begin
  if owner_id is null then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));

  select * into original from public.workout_groups where id = group_id and user_id = owner_id for update;
  select * into source from public.raw_activities where id = source_id and user_id = owner_id and workout_group_id = group_id for update;

  if original.id is null or source.id is null or original.primary_activity_id is not distinct from source.id then
    raise invalid_parameter_value using message = 'Choose a secondary source to separate';
  end if;

  insert into public.workout_groups(user_id,title,sport_slug,sport_category,started_at,ended_at)
    values(owner_id,original.title,source.sport_slug,source.sport_category,source.started_at,source.ended_at) returning id into new_group_id;
  update public.raw_activities set workout_group_id = new_group_id where id = source_id and user_id = owner_id;
  update public.workout_groups set primary_activity_id = source_id where id = new_group_id and user_id = owner_id;
  update public.workout_groups set resolved = true
    where id = group_id and user_id = owner_id and primary_activity_id is not null
    and (select count(*) from public.raw_activities where user_id = owner_id and workout_group_id = group_id) = 1;

  return new_group_id;
end;
$$;

create function public.split_workout_source(group_id uuid, source_id uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select pacelab_private.split_workout_source(group_id, source_id); $$;
revoke all on function pacelab_private.split_workout_source(uuid,uuid), public.split_workout_source(uuid,uuid) from public, anon, authenticated;
grant execute on function pacelab_private.split_workout_source(uuid,uuid), public.split_workout_source(uuid,uuid) to authenticated;
notify pgrst, 'reload schema';
