import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const { PGlite } = await import(process.env.PACELAB_PGLITE_MODULE || '@electric-sql/pglite');
const migrations = new URL('../../supabase/migrations/', import.meta.url);

const db = new PGlite();
await db.exec(`
  create role anon;
  create role service_role bypassrls;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  create schema storage;
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit int);
  create table storage.objects(bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(text) returns text[] language sql immutable as
    $$ select string_to_array($1, '/') $$;
  grant usage on schema storage to authenticated;
  grant select, insert on storage.objects to authenticated;
  alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
`);
for (const name of readdirSync(migrations).sort()) {
  const sql = readFileSync(new URL(name, migrations), 'utf8').replace('create extension if not exists "pgcrypto";', '');
  await db.exec(sql);
}
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const group = '33333333-3333-4333-8333-333333333333';
const hash = 'f'.repeat(64);
const file = a + '/' + hash + '.gpx';
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const login = async id => {
  await db.exec('reset role; set role authenticated;');
  await query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
};
await query('insert into auth.users values ($1),($2)', [a,b]);
await query(`insert into public.workout_groups(id,user_id,title,sport_slug,sport_category,started_at,ended_at)
  values ($1,$2,'Other owner','running','cardio_distance',now() - interval '1 hour',now())`, [group,b]);
await query(`insert into public.connected_devices(user_id,provider,external_user_id,access_token_enc)
  values ($1,'garmin','example','secret-value')`, [a]);

await login(a);
assert.equal((await query('select * from public.workout_groups')).length, 0);
assert.equal((await query('select provider from public.connected_devices'))[0].provider, 'garmin');
await assert.rejects(query('select access_token_enc from public.connected_devices'), { code: '42501' });
await assert.rejects(query("update public.connected_devices set status = 'disconnected'"), { code: '42501' });
await assert.rejects(query(`insert into public.planned_workouts(user_id,planned_date,sport_slug,sport_category,title,completed_group_id)
  values ($1,current_date,'running','cardio_distance','Invalid owner',$2)`, [a,group]), { code: '23503' });
await assert.rejects(query(`insert into public.raw_activities(user_id,workout_group_id,provider,external_id,sport_slug,sport_category,started_at,ended_at,duration_sec)
  values ($1,$2,'file','invalid','running','cardio_distance',now(),now(),100)`, [a,group]), { code: '42501' });

const now = Date.now();
const payload = {
  title: 'Owned import', sport: 'running', category: 'cardio_distance', duration_sec: 3600,
  started_at: new Date(now - 3700000).toISOString(), ended_at: new Date(now - 100000).toISOString(),
  samples: [{time: 1}, {time: 2}], clean: [{time: 1}, {time: 2}], flags: [],
  has_gps: false, distance_meters: 3000,
};
await assert.rejects(query('select public.import_workout($1,$2,$3)', [payload,file,hash]), { code: '22023' });
await query("insert into storage.objects values ('raw-workouts',$1)", [file]);
const imported = (await query('select public.import_workout($1,$2,$3) as result', [payload,file,hash]))[0].result;
assert.equal(imported.duplicate, false);
assert.equal((await query('select public.import_workout($1,$2,$3) as result', [payload,file,hash]))[0].result.duplicate, true);
const snapshot = (await query('select public.performance_snapshot(7) as result'))[0].result;
assert.equal(snapshot.sessions, 1);
assert.equal(snapshot.distanceMeters, 3000);
const token = (await query("select public.manage_mcp_token('create') as result"))[0].result.token;
const tokenId = (await query("select public.manage_mcp_token('list') as result"))[0].result[0].id;

await login(b);
assert.deepEqual((await query("select public.manage_mcp_token('list') as result"))[0].result, []);
await query("select public.manage_mcp_token('revoke',$1)", [tokenId]);
assert.equal((await query('select public.performance_snapshot(7) as result'))[0].result.sessions, 0);

await db.exec('reset role; set role anon');
assert.equal((await query('select public.mcp_performance_snapshot($1,7) as result', [token]))[0].result.sessions, 1);
assert.equal((await query('select public.mcp_performance_snapshot($1,7) as result', ['plm_'+'0'.repeat(64)]))[0].result, null);
await assert.rejects(query("select public.manage_mcp_token('list')"), { code: '42501' });
await assert.rejects(query('select public.performance_snapshot(7)'), { code: '42501' });

await login(a);
await query("select public.manage_mcp_token('revoke',$1)", [tokenId]);
await db.exec('reset role; set role anon');
assert.equal((await query('select public.mcp_performance_snapshot($1,7) as result', [token]))[0].result, null);
assert.equal((await query('select * from public.workout_groups')).length, 0);

const activity = {
  title: 'Wearable import', externalId: 'activity1', sport: 'running',
  durationSeconds: 3600, distanceMeters: 4000,
  startedAt: payload.started_at, endedAt: payload.ended_at,
};
const ingest = async (provider, owner, items) => (await query(
  'select public.ingest_wearable_activities($1,$2,$3,$4) as result',
  ['terra', provider, owner, JSON.stringify(items)],
))[0].result;

await assert.rejects(ingest('garmin', 'linked-terra', [activity]), { code: '42501' });
await db.exec('reset role');
await query("insert into pacelab_private.wearable_connections (integration,provider,external_user_id,user_id) values ('terra','garmin','linked-terra',$1), ('terra','fitbit','linked-fitbit',$1)",[a]);
await db.exec('set role service_role');
assert.deepEqual(await ingest('garmin', 'unknown', [activity]), {linked: false});
assert.deepEqual(await ingest('garmin', 'linked-terra', [activity]), {linked: true, inserted: 1, updated: 0, duplicateCandidates: 1});
assert.equal((await ingest('garmin', 'linked-terra', [activity])).updated, 1);
assert.equal((await query("select count(*)::int as count from public.raw_activities where user_id = $1 and provider='garmin'", [a]))[0].count, 1);
await assert.rejects(ingest('fitbit', 'linked-fitbit', [{...activity, externalId:'would-rollback'}, {...activity, externalId:'', durationSeconds:0}]), {code:'22023'});
assert.equal((await query("select count(*)::int as count from public.raw_activities where user_id = $1 and provider='fitbit'", [a]))[0].count, 0);
const secondaryId = (await query("select id from public.raw_activities where user_id = $1 and provider='garmin'", [a]))[0].id;
await login(b);
await assert.rejects(query('select public.split_workout_source($1,$2)', [imported.group_id,secondaryId]), {code:'22023'});
await login(a);
assert.equal((await query('select public.performance_snapshot(7) as result'))[0].result.sessions, 0);
await query('select public.split_workout_source($1,$2)', [imported.group_id,secondaryId]);
assert.equal((await query('select public.performance_snapshot(7) as result'))[0].result.sessions, 2);

const goal = (await query("insert into public.performance_goals(user_id,title,target_date) values($1,'Goal',current_date) returning id", [a]))[0].id;
const exp = (await query("insert into public.performance_experiments(user_id,title,hypothesis,metric,ends_on) values($1,'Test','Hypothesis','Metric',current_date) returning id", [a]))[0].id;
await assert.rejects(query("select public.claim_performance_report($1,'test','{}')",[a]),{code:'42501'});
await login(b);
assert.equal((await query('select * from public.performance_goals')).length, 0);
assert.equal((await query("update public.performance_experiments set outcome = 'unowned' where id=$1 returning id",[exp])).length,0);
await assert.rejects(query("insert into public.performance_goals(user_id,title,target_date) values($1,'Wrong owner',current_date)", [a]), {code:'42501'});

await db.exec('reset role; set role service_role');
const report = (await query("select public.claim_performance_report($1,'test','{}') as id",[a]))[0].id;
assert.ok(report);
assert.equal((await query("select public.claim_performance_report($1,'test','{}') as id",[a]))[0].id,null);
await query("update public.performance_reports set status='ready',analysis='Fixture analysis' where id=$1",[report]);
await login(b);
assert.equal((await query('select * from public.performance_reports')).length,0);
await login(a);
assert.equal((await query('select id from public.performance_goals'))[0].id,goal);
assert.equal((await query('select analysis from public.performance_reports'))[0].analysis,'Fixture analysis');
await assert.rejects(query("update public.performance_reports set status = 'failed'"), {code:'42501'});

await assert.rejects(query('select public.reserve_billing_checkout($1,true)', [a]), {code:'42501'});
await db.exec('reset role; set role service_role');
await query("insert into public.billing_customers values ($1,true,'cus_owner_live'),($1,false,'cus_owner_test'),($2,true,'cus_other_live')", [a,b]);
const checkout = (await query('select public.reserve_billing_checkout($1,true) as result', [a]))[0].result;
assert.ok(checkout.id);
assert.equal((await query('select public.reserve_billing_checkout($1,true) as result', [a]))[0].result.id, checkout.id);
assert.notEqual((await query('select public.reserve_billing_checkout($1,false) as result', [a]))[0].result.id, checkout.id);
await query("select public.record_billing_subscription('sub_owner','cus_owner_live',true,'active',now() + interval '1 day',now())");
await query("select public.record_billing_subscription('sub_owner','cus_owner_live',true,'canceled',now(),now() - interval '1 minute')");
assert.equal((await query('select public.reserve_billing_checkout($1,true) as result', [a]))[0].result,null);
await login(b);
assert.equal((await query('select status from public.billing_subscriptions')).length,0);
await login(a);
assert.deepEqual(await query('select status from public.billing_subscriptions'),[{status:'active'}]);
await assert.rejects(query('select stripe_subscription_id from public.billing_subscriptions'),{code:'42501'});
await assert.rejects(query('select stripe_customer_id from public.billing_customers'),{code:'42501'});

console.log('All migrations applied. Passed tenant isolation, import retry, wearable transaction integrity, duplicate resolution, MCP access and revocation, planning/report permissions, and membership isolation and checkout idempotency.');
await db.close();
