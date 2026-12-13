alter table public.planned_workouts add column steps jsonb not null default '[]'::jsonb check(jsonb_typeof(steps)='array');
alter table public.planned_workouts add column planned_rpe smallint check(planned_rpe between 1 and 10);
alter table public.planned_workouts add column version integer not null default 1;
create table public.daily_checkins (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  resting_hr smallint check(resting_hr between 25 and 240),
  hrv_rmssd double precision check(hrv_rmssd > 0 and hrv_rmssd <= 500),
  sleep_min smallint check(sleep_min between 0 and 1440),
  sleep_quality smallint check(sleep_quality between 1 and 5),
  soreness smallint check(soreness between 1 and 10),
  fatigue smallint check(fatigue between 1 and 10),
  notes text check(length(notes)<=4000),
  version integer not null default 1,
  primary key(user_id,date)
);
create table public.activity_samples (
  activity_id uuid primary key references public.raw_activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  raw_samples jsonb not null,
  clean_samples jsonb not null,
  flags jsonb not null default '[]'::jsonb,
  file_hash text not null,
  unique(user_id,file_hash)
);
alter table public.daily_checkins enable row level security;
alter table public.activity_samples enable row level security;
create policy own_checkins on public.daily_checkins for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy own_samples on public.activity_samples for select to authenticated using(auth.uid()=user_id);
grant select,insert,update on public.daily_checkins to authenticated;
grant select on public.activity_samples to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('raw-workouts','raw-workouts',false,4194304) on conflict(id) do nothing;
create policy own_raw_uploads on storage.objects for insert to authenticated with check(bucket_id='raw-workouts' and (storage.foldername(name))[1]=auth.uid()::text);
create policy own_raw_downloads on storage.objects for select to authenticated using(bucket_id='raw-workouts' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.import_workout(p jsonb, file_key text, file_hash text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  owner_id uuid:=auth.uid(); group_id uuid; activity_id uuid; existing uuid; start_time timestamptz; end_time timestamptz;
  zone text; local_date date;
begin
  if owner_id is null then raise exception 'Authentication required'; end if;
  if file_key not like owner_id::text||'/%' or length(file_hash)<>64 then raise exception 'Invalid import identity'; end if;
  if jsonb_array_length(p->'samples')>50000 or (p->>'duration_sec')::integer<=0 then raise exception 'Invalid activity'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select s.activity_id into existing from public.activity_samples s where s.user_id=owner_id and s.file_hash=import_workout.file_hash;
  if existing is not null then
    return jsonb_build_object('duplicate',true,'activity_id',existing);
  end if;
  start_time:=(p->>'started_at')::timestamptz; end_time:=(p->>'ended_at')::timestamptz;
  if end_time<=start_time then raise exception 'Invalid timestamps'; end if;
  select w.id into group_id from public.workout_groups w
    where w.user_id=owner_id and w.sport_slug=p->>'sport'
    and abs(extract(epoch from (w.started_at-start_time)))<=300
    and greatest(0,extract(epoch from (least(w.ended_at,end_time)-greatest(w.started_at,start_time)))) /
      greatest(1,least(extract(epoch from (w.ended_at-w.started_at)),extract(epoch from (end_time-start_time))))>=0.8
    order by abs(extract(epoch from (w.started_at-start_time))) limit 1;
  if group_id is null then
    insert into public.workout_groups(user_id,title,sport_slug,sport_category,started_at,ended_at)
    values(owner_id,left(p->>'title',200),p->>'sport',p->>'category',start_time,end_time) returning id into group_id;
  else
    update public.workout_groups set resolved=false where id=group_id;
  end if;
  insert into public.raw_activities(user_id,workout_group_id,provider,external_id,device_model,sport_slug,sport_category,
    started_at,ended_at,duration_sec,distance_meters,avg_hr_bpm,max_hr_bpm,avg_power_watts,has_gps,fit_file_path,raw_payload)
  values(owner_id,group_id,'file',file_hash,'File import',p->>'sport',p->>'category',start_time,end_time,
    (p->>'duration_sec')::integer,(p->>'distance_meters')::double precision,(p->>'avg_hr')::smallint,
    (p->>'max_hr')::smallint,(p->>'avg_power')::integer,(p->>'has_gps')::boolean,file_key,
    jsonb_build_object('file_hash',file_hash,'flags',p->'flags')) returning id into activity_id;
  insert into public.activity_samples(activity_id,user_id,raw_samples,clean_samples,flags,file_hash)
    values(activity_id,owner_id,p->'samples',p->'clean',p->'flags',file_hash);
  update public.workout_groups set primary_activity_id=activity_id where id=group_id and primary_activity_id is null;
  update public.workout_groups set rpe=coalesce(rpe,(p->>'rpe')::smallint) where id=group_id;
  select coalesce(settings->'athlete'->>'timezone','UTC') into zone from public.dashboard_preferences where user_id=owner_id;
  local_date:=(start_time at time zone coalesce(zone,'UTC'))::date;
  update public.planned_workouts set completed_group_id=group_id,version=version+1
    where id=(select id from public.planned_workouts where user_id=owner_id and planned_date=local_date
      and sport_slug=p->>'sport' and completed_group_id is null and not exists(select 1 from public.planned_workouts bound where bound.user_id=owner_id and bound.completed_group_id=group_id) order by
      abs(coalesce(target_duration_min,0)-(p->>'duration_sec')::integer/60.0),id limit 1);
  return jsonb_build_object('duplicate',false,'activity_id',activity_id,'group_id',group_id);
end;
$$;
revoke all on function public.import_workout(jsonb,text,text) from public,anon;
grant execute on function public.import_workout(jsonb,text,text) to authenticated;
