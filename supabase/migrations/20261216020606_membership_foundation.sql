create table public.billing_customers (
  user_id uuid not null references auth.users(id) on delete cascade,
  is_live boolean not null,
  stripe_customer_id text not null unique,
  primary key(user_id, is_live)
);
alter table public.billing_customers enable row level security;
revoke all on table public.billing_customers from public, anon, authenticated;
grant select, insert on table public.billing_customers to service_role;

create table public.billing_subscriptions (
  stripe_subscription_id text primary key,
  user_id uuid not null,
  is_live boolean not null,
  status text not null,
  period_ends_at timestamptz,
  observed_at timestamptz not null,
  foreign key (user_id, is_live) references public.billing_customers(user_id, is_live) on delete cascade
);
create index billing_subscription_owner on public.billing_subscriptions(user_id,is_live);
alter table public.billing_subscriptions enable row level security;
revoke all on table public.billing_subscriptions from public, anon, authenticated;
grant select (user_id, is_live, status, period_ends_at) on table public.billing_subscriptions to authenticated;
grant select, insert, update on table public.billing_subscriptions to service_role;
create policy own_billing_subscription on public.billing_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

create table public.billing_checkout_attempts (
  user_id uuid not null,
  is_live boolean not null,
  attempt_id uuid not null,
  expires_at timestamptz not null,
  primary key (user_id,is_live),
  foreign key (user_id, is_live) references public.billing_customers(user_id, is_live) on delete cascade
);
alter table public.billing_checkout_attempts enable row level security;
revoke all on table public.billing_checkout_attempts from public, anon, authenticated;
grant select, insert, update on table public.billing_checkout_attempts to service_role;

create function public.reserve_billing_checkout(owner_id uuid, live_mode boolean)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  attempt public.billing_checkout_attempts%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('pacelab-checkout:' || owner_id::text || live_mode::text, 0));
  if exists (
    select 1 from public.billing_subscriptions
    where user_id = owner_id and is_live = live_mode
      and status in ('active','trialing','past_due','unpaid','incomplete','paused')
  ) then return null; end if;

  insert into public.billing_checkout_attempts(user_id,is_live,attempt_id,expires_at)
    values(owner_id,live_mode,gen_random_uuid(),date_trunc('second',now()) + interval '23 hours')
    on conflict (user_id,is_live) do update
      set attempt_id = excluded.attempt_id, expires_at = excluded.expires_at
      where billing_checkout_attempts.expires_at <= now();
  select * into attempt from public.billing_checkout_attempts where user_id = owner_id and is_live = live_mode;
  return jsonb_build_object('id', attempt.attempt_id, 'expiresAt', extract(epoch from attempt.expires_at)::bigint);
end;
$$;
revoke all on function public.reserve_billing_checkout(uuid,boolean) from public, anon, authenticated;
grant execute on function public.reserve_billing_checkout(uuid,boolean) to service_role;

create function public.record_billing_subscription(
  subscription_id text, customer_id text, live_mode boolean, subscription_status text,
  period_end timestamptz, observed timestamptz
)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid;
begin
  select user_id into owner_id from public.billing_customers where stripe_customer_id = customer_id and is_live = live_mode;
  if owner_id is null then return false; end if;

  insert into public.billing_subscriptions(stripe_subscription_id,user_id,is_live,status,period_ends_at,observed_at)
    values(subscription_id,owner_id,live_mode,subscription_status,period_end,observed)
    on conflict(stripe_subscription_id) do update
      set status = excluded.status, period_ends_at = excluded.period_ends_at, observed_at = excluded.observed_at
      where billing_subscriptions.user_id = excluded.user_id and billing_subscriptions.is_live = excluded.is_live
        and billing_subscriptions.observed_at < excluded.observed_at;
  return true;
end;
$$;
revoke all on function public.record_billing_subscription(text,text,boolean,text,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.record_billing_subscription(text,text,boolean,text,timestamptz,timestamptz) to service_role;
notify pgrst, 'reload schema';

create table public.billing_risk_events (
  stripe_event_id text primary key,
  event_type text not null check (event_type in ('charge.dispute.created','charge.refunded','radar.early_fraud_warning.created')),
  stripe_object_id text not null,
  is_live boolean not null,
  received_at timestamptz not null default now()
);
alter table public.billing_risk_events enable row level security;
revoke all on table public.billing_risk_events from public, anon, authenticated;
grant select, insert on table public.billing_risk_events to service_role;
notify pgrst, 'reload schema';
