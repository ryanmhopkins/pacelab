create index if not exists workout_groups_owner_started_idx
  on public.workout_groups(user_id, started_at);

-- Bound the output to aggregate training data and require a resolved, owned activity.
create function pacelab_private.performance_snapshot(owner_id uuid, days integer)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with time_range as (
    select statement_timestamp() as ends_at,
           statement_timestamp() - make_interval(days => days) as starts_at
  ), sessions as (
    select a.duration_sec, a.distance_meters,
           case when g.sport_slug in ('running', 'walking', 'cycling', 'swimming', 'rowing', 'strength', 'hiit', 'yoga')
                then g.sport_slug else 'other' end as sport
    from public.workout_groups g
    join public.raw_activities a on a.user_id = g.user_id and a.workout_group_id = g.id and a.id = g.primary_activity_id
    cross join time_range r
    where g.user_id = owner_id and g.resolved and a.duration_sec > 0
      and g.started_at >= r.starts_at and g.started_at < r.ends_at
  ), sports as (
    select sport, count(*) as sessions, sum(duration_sec) as duration_seconds from sessions group by sport
  )
  select jsonb_build_object(
    'from', (select starts_at from time_range),
    'to', (select ends_at from time_range),
    'sessions', count(*),
    'durationSeconds', coalesce(sum(duration_sec), 0),
    'distanceMeters', sum(distance_meters) filter (where distance_meters >= 0 and distance_meters < 'Infinity'::float8),
    'distanceCoverage', count(*) filter (where distance_meters >= 0 and distance_meters < 'Infinity'::float8),
    'bySport', coalesce((select jsonb_object_agg(sport, jsonb_build_object('sessions', sessions, 'durationSeconds', duration_seconds)) from sports), '{}'::jsonb)
  ) from sessions;
$$;
revoke all on function pacelab_private.performance_snapshot(uuid, integer) from public, anon, authenticated;
grant execute on function pacelab_private.performance_snapshot(uuid, integer) to authenticated;

create function public.performance_snapshot(days integer)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if days is null or days not in (7,30) then raise invalid_parameter_value; end if;
  return pacelab_private.performance_snapshot(auth.uid(), days);
end;
$$;
revoke all on function public.performance_snapshot(integer) from public, anon, authenticated;
grant execute on function public.performance_snapshot(integer) to authenticated;

create table pacelab_private.mcp_access_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  revoked_at timestamptz
);
create index mcp_access_tokens_owner_idx on pacelab_private.mcp_access_tokens(user_id, created_at desc);
alter table pacelab_private.mcp_access_tokens enable row level security;

create function pacelab_private.manage_mcp_token(operation text, token_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  secret text;
begin
  if owner_id is null then raise insufficient_privilege; end if;

  case operation
    when 'list' then
      return coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'createdAt', created_at, 'expiresAt', expires_at) order by created_at desc)
        from pacelab_private.mcp_access_tokens
        where user_id = owner_id and revoked_at is null and expires_at > now()
      ), '[]'::jsonb);
    when 'create' then
      perform pg_advisory_xact_lock(hashtextextended('pacelab-mcp:' || owner_id::text, 0));
      -- Limit the issuance rate even if the user revokes existing tokens.
      if (select count(*) from pacelab_private.mcp_access_tokens where user_id = owner_id and created_at > now() - interval '1 day') >= 5
        or (select count(*) from pacelab_private.mcp_access_tokens where user_id = owner_id and revoked_at is null and expires_at > now()) >= 5 then
        raise exception using errcode = '54000', message = 'Token limit reached';
      end if;
      delete from pacelab_private.mcp_access_tokens where user_id = owner_id and expires_at < now() - interval '1 day';
      secret := 'plm_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      insert into pacelab_private.mcp_access_tokens(user_id, token_hash)
        values (owner_id, sha256(convert_to(secret, 'UTF8')));
      return jsonb_build_object('token', secret);
    when 'revoke' then
      update pacelab_private.mcp_access_tokens set revoked_at = now()
        where id = token_id and user_id = owner_id and revoked_at is null;
      return '{}'::jsonb;
    else raise invalid_parameter_value;
  end case;
end;
$$;

create function public.manage_mcp_token(operation text, token_id uuid default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select pacelab_private.manage_mcp_token(operation, token_id); $$;

-- This restricted RPC has no user-id parameter. The credential alone selects the account.
create function pacelab_private.mcp_performance_snapshot(token text, days integer)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  owner_id uuid;
begin
  if token is null or token !~ '^plm_[0-9a-f]{64}$' then return null; end if;
  select user_id into owner_id from pacelab_private.mcp_access_tokens
    where token_hash = sha256(convert_to(token, 'UTF8')) and revoked_at is null and expires_at > now();
  if owner_id is null then return null; end if;
  if days is null then return '{}'::jsonb; end if;
  if days not in (7,30) then raise invalid_parameter_value; end if;
  return pacelab_private.performance_snapshot(owner_id, days);
end;
$$;

create function public.mcp_performance_snapshot(token text, days integer default null)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select pacelab_private.mcp_performance_snapshot(token, days); $$;

grant usage on schema pacelab_private to anon;
revoke all on function pacelab_private.manage_mcp_token(text, uuid), public.manage_mcp_token(text, uuid)
  from public, anon, authenticated;
grant execute on function pacelab_private.manage_mcp_token(text, uuid), public.manage_mcp_token(text, uuid) to authenticated;
revoke all on function pacelab_private.mcp_performance_snapshot(text, integer), public.mcp_performance_snapshot(text, integer)
  from public, anon, authenticated;
grant execute on function pacelab_private.mcp_performance_snapshot(text, integer), public.mcp_performance_snapshot(text, integer) to anon;
notify pgrst, 'reload schema';
