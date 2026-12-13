import { validAthleteSettings } from '@/lib/health/athlete-settings';
import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function GET() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data, error } = await db.from('dashboard_preferences').select('settings,version').eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Preferences could not be loaded' }, { status: 500 });
  return NextResponse.json({ ...(data || { settings: {}, version: 0 }), email: user.email || '' }, { headers: { 'Cache-Control': 'private, no-store' } });
}

const moduleIds = ['welcome','progress','time','distance','heart-rate','activity','mix','plan','recent','wearables','steps','sleep','vo2max','load','workout-streak','goal-streak'];
const providers = ['garmin','coros','apple_health','suunto','zepp','fitbit'];

export async function PUT(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const s = body?.settings;
  if (!s || !['light','dark','system'].includes(s.theme) || !Array.isArray(s.order) ||
      new Set(s.order).size !== s.order.length ||
      !s.order.every((id: string) => (moduleIds.includes(id) || id === 'compliance')) ||
      !moduleIds.filter(id => !id.endsWith('-streak')).every(id => s.order.includes(id)) ||
      !Array.isArray(s.hidden) || !s.hidden.every((id: string) => (moduleIds.includes(id) || id === 'compliance')) ||
      !Array.isArray(s.priority) || s.priority.length !== providers.length ||
      new Set(s.priority).size !== providers.length || !s.priority.every((id: string) => providers.includes(id)) ||
      ![7, 30].includes(s.range) || !['running','cycling','general'].includes(s.vo2Sport) ||
      !Number.isInteger(body.version) || body.version < 0 ||
      !(s.restingHr === null || (Number.isFinite(s.restingHr) && s.restingHr >= 25 && s.restingHr <= 120)) ||
      !(s.maxHr === null || (Number.isFinite(s.maxHr) && s.maxHr >= 100 && s.maxHr <= 240)) ||
      (s.maxHr !== null && s.restingHr !== null && s.maxHr <= s.restingHr)) {
    return NextResponse.json({ error: 'Invalid dashboard settings' }, { status: 400 });
  }
  if (s.athlete !== undefined && !validAthleteSettings(s.athlete)) {
    return NextResponse.json({ error: 'Check your athlete settings and zone boundaries' }, { status: 400 });
  }
  const order = [...s.order.filter((id: string) => id !== 'compliance')];
  moduleIds.forEach(id => { if (!order.includes(id)) order.push(id); });
  const settings = { layoutVersion: 3, athlete: s.athlete, theme: s.theme, order, hidden: [...new Set(s.hidden.filter((id: string) => id !== 'compliance'))], priority: s.priority,
    range: s.range, vo2Sport: s.vo2Sport, restingHr: s.restingHr, maxHr: s.maxHr };
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const values = { user_id: user.id, settings, version: body.version + 1, updated_at: new Date().toISOString() };
  const result = body.version === 0
    ? await db.from('dashboard_preferences').insert(values).select('version').maybeSingle()
    : await db.from('dashboard_preferences').update(values).eq('user_id', user.id).eq('version', body.version).select('version').maybeSingle();
  if (result.error?.code === '23505' || (!result.error && !result.data)) {
    return NextResponse.json({ error: 'Settings changed in another tab. Reload to continue.' }, { status: 409 });
  }
  if (result.error) return NextResponse.json({ error: 'Preferences could not be saved' }, { status: 500 });
  return NextResponse.json({ version: result.data!.version });
}
