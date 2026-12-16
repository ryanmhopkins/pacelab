create table public.performance_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 140),
  target_date date not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index performance_goals_owner_date on public.performance_goals(user_id, target_date);
alter table public.performance_goals enable row level security;
revoke all on table public.performance_goals from public, anon, authenticated;
grant select, insert, update on table public.performance_goals to authenticated;
create policy own_performance_goals on public.performance_goals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.performance_experiments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 140),
  hypothesis text not null check (length(btrim(hypothesis)) between 1 and 600),
  metric text not null check (length(btrim(metric)) between 1 and 140),
  ends_on date not null,
  outcome text check (length(btrim(outcome)) between 1 and 600),
  created_at timestamptz not null default now()
);
create index performance_experiments_owner_date on public.performance_experiments(user_id, ends_on);
alter table public.performance_experiments enable row level security;
revoke all on table public.performance_experiments from public, anon, authenticated;
grant select, insert, update on table public.performance_experiments to authenticated;
create policy own_performance_experiments on public.performance_experiments for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.performance_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','ready','failed')),
  model text not null check (length(model) between 1 and 100),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
  analysis text check (length(analysis) between 1 and 8000),
  created_at timestamptz not null default now(),
  check ((status = 'ready') = (analysis is not null))
);
create index performance_reports_owner_recent on public.performance_reports(user_id, created_at desc);
alter table public.performance_reports enable row level security;
revoke all on table public.performance_reports from public, anon, authenticated;
grant select, delete on table public.performance_reports to authenticated;
grant select, insert, update on table public.performance_reports to service_role;
create policy read_own_performance_reports on public.performance_reports for select to authenticated
  using ((select auth.uid()) = user_id);
create policy delete_own_finished_performance_reports on public.performance_reports for delete to authenticated
  using ((select auth.uid()) = user_id and status = 'ready' and created_at < now() - interval '6 hours');

create function public.claim_performance_report(owner_id uuid, report_model text, facts jsonb)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  report_id uuid;
begin
  if owner_id is null then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('pacelab-analyst:' || owner_id::text, 0));

  if exists (select 1 from public.performance_reports
    where user_id = owner_id and created_at >= now() - interval '6 hours' and status = 'ready')
    or exists (select 1 from public.performance_reports
    where user_id = owner_id and created_at >= now() - interval '10 minutes') then
    return null;
  end if;

  update public.performance_reports set status = 'failed'
    where user_id = owner_id and status = 'pending';
  insert into public.performance_reports(user_id,model,evidence)
    values(owner_id,report_model,facts) returning id into report_id;
  return report_id;
end;
$$;

revoke all on function public.claim_performance_report(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.claim_performance_report(uuid,text,jsonb) to service_role;
notify pgrst, 'reload schema';
