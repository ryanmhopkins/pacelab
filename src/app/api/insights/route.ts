import { exampleData } from '@/lib/health/demo';
import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { aggregateSteps, canonicalSleep, canonicalVo2, trainingLoad, type Observation } from '@/lib/health/engine';

export async function GET(req: NextRequest) {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const start = Number(req.nextUrl.searchParams.get('start'));
  const end = Number(req.nextUrl.searchParams.get('end'));
  if (!start || !end || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end-start > 100*86400000) {
    return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
  }
  // Day boundaries are supplied by the browser in the user's local timezone, including DST.
  const bounds = (req.nextUrl.searchParams.get('days') || '').split(',').map(Number);
  if (bounds.length < 2 || bounds.length > 101 || bounds[0] !== start || bounds.at(-1) !== end ||
      bounds.some((v,i) => !Number.isFinite(v) || (i > 0 && (v-bounds[i-1] < 23*3600000 || v-bounds[i-1] > 25*3600000)))) {
    return NextResponse.json({ error: 'Invalid daily boundaries' }, { status: 400 });
  }
  async function fetchWellness() {
    const rows: Observation[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await db.from('wellness_observations')
        .select('id,provider,external_id,kind,started_at,ended_at,value,granularity,sport')
        .eq('user_id', user!.id).gte('ended_at', new Date(start).toISOString())
        .lt('started_at', new Date(end).toISOString())
        .order('started_at').order('id').range(offset, offset + 999);
      if (page.error) return { data: rows, error: page.error };
      rows.push(...page.data as Observation[]);
      if (page.data.length < 1000) return { data: rows, error: null };
    }
  }
  const [wellness, groups, preferences] = await Promise.all([
    fetchWellness(),
    db.from('workout_groups').select('id,started_at,primary_activity_id,rpe,raw_activities(id,duration_sec,avg_hr_bpm)')
      .eq('user_id',user.id).eq('resolved',true).gte('started_at',new Date(start).toISOString()).lt('started_at',new Date(end).toISOString()).limit(2001),
    db.from('dashboard_preferences').select('settings').eq('user_id',user.id).maybeSingle(),
  ]);
  if (wellness.error || groups.error || preferences.error ||
      (groups.data?.length || 0) > 2000) return NextResponse.json({ error: 'Insights could not be loaded completely' }, { status: 500 });
  const settings = preferences.data?.settings || {};
  const priority = settings.priority || ['garmin','coros','apple_health','suunto','zepp','fitbit'];
  const demo = req.nextUrl.searchParams.get('demo') === '1';
  const examples = exampleData(bounds);
  const observations = demo ? examples.observations : (wellness.data || []) as Observation[];
  const days = bounds.slice(0,-1).map((left,i) => ({
    date: new Date(left).toISOString(), ...aggregateSteps(observations,left,bounds[i+1],priority),
  }));
  const activities = demo ? examples.activities : (groups.data || []).map(group => {
    const records = group.raw_activities as { id: string; duration_sec: number; avg_hr_bpm: number | null }[];
    // Only the chosen canonical source contributes. Unresolved primary data is unscored.
    const primary = records.find(record => record.id === group.primary_activity_id);
    return { id: group.id, started_at: group.started_at, duration_min: primary ? primary.duration_sec/60 : 0,
      avg_hr: primary?.avg_hr_bpm ?? null, rpe: group.rpe };
  });
  const sleep = canonicalSleep(observations,priority).filter(row => Date.parse(row.ended_at) >= start && Date.parse(row.ended_at) < end);
  return NextResponse.json({ days, sleep, vo2max: canonicalVo2(observations,priority),
    load: trainingLoad(activities,{ priority, restingHr: settings.restingHr ?? null, maxHr: settings.maxHr ?? null }),
    source: demo ? 'example' : 'synced', from: start, to: end },
    { headers: { 'Cache-Control': 'private, no-store' } });
}
