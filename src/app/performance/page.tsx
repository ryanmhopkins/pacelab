import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { weeklySummary } from '../../../lib/performance/weekly-summary';
import { ThemeControl } from './theme-control';
import './performance.css';

export const dynamic = 'force-dynamic';

const sevenDays = 7 * 24 * 60 * 60 * 1000;
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export default async function Performance() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const now = Date.now();
  const from = new Date(now - sevenDays).toISOString();
  const to = new Date(now).toISOString();
  const [workouts, preferences, cookieStore] = await Promise.all([
    db.from('workout_groups')
      .select('id,title,sport_slug,started_at,resolved,primary_activity_id,raw_activities!raw_activities_workout_group_id_fkey(id,duration_sec,distance_meters)')
      .eq('user_id', user.id)
      .gte('started_at', from)
      .lt('started_at', to)
      .order('started_at', { ascending: false })
      .order('id')
      .limit(501),
    db.from('dashboard_preferences').select('settings').eq('user_id', user.id).maybeSingle(),
    cookies(),
  ]);

  const preferredTheme = cookieStore.get('pacelab-theme')?.value ?? preferences.data?.settings?.theme;
  const theme = preferredTheme === 'light' || preferredTheme === 'dark' ? preferredTheme : 'system';
  const rows = workouts.data ?? [];
  const complete = !workouts.error && rows.length <= 500;
  const sessions = rows.flatMap(row => {
    const primary = row.raw_activities.find(activity => activity.id === row.primary_activity_id);
    if (!row.resolved || !primary || primary.duration_sec <= 0) return [];
    return [{
      id: row.id, title: row.title, sport: row.sport_slug, startedAt: row.started_at,
      durationSeconds: primary.duration_sec, distanceMeters: primary.distance_meters,
    }];
  });
  const report = weeklySummary(sessions, from, to);
  const distanceCount = sessions.filter(session => session.distanceMeters !== null).length;
  const needsSource = rows.length - sessions.length;

  return (
    <div className="performance-shell" data-performance-theme={theme}>
      <header className="performance-header">
        <Link href="/performance" className="performance-brand">pacelab</Link>
        <nav aria-label="Workspace">
          <Link href="/performance" aria-current="page">Overview</Link>
          <Link href="/training">Training</Link>
          <Link href="/training?view=wellness">Recovery</Link>
          <Link href="/performance/planning">Planning</Link>
          <Link href="/performance/analyst">Analyst</Link>
          <Link href="/performance/connections">Connections</Link>
          <Link href="/performance/membership">Membership</Link>
        </nav>
        <div className="performance-settings">
          <ThemeControl initialTheme={theme} />
          <form action={signOut}><button className="performance-control">Sign out</button></form>
        </div>
      </header>
      <main className="performance-main">
        <div className="performance-intro">
          <div>
            <h1>Performance overview</h1>
            <p>Your recorded training over the last seven days.</p>
          </div>
          <Link className="performance-primary" href="/training?view=import">Import workout</Link>
        </div>

        {!complete ? <p role="alert" className="performance-empty">Your training history could not be loaded completely. Refresh to try again.</p> : <>
          <dl className="performance-stats">
            <div><dt>Sessions</dt><dd>{report.sessions}</dd></div>
            <div><dt>Training time</dt><dd>{numbers.format(report.durationSeconds / 60)} <span>min</span></dd></div>
            <div><dt>Recorded distance</dt><dd>{distanceCount ? <>{numbers.format(report.distanceMeters / 1609.344)} <span>mi</span></> : '—'}</dd>
              {distanceCount > 0 && distanceCount < report.sessions && <small>{distanceCount} of {report.sessions} sessions</small>}</div>
          </dl>
          <section className="performance-activity" aria-labelledby="performance-recent">
            <h2 id="performance-recent">Recent workouts</h2>
            {needsSource > 0 && <p>{needsSource} {needsSource === 1 ? 'workout needs' : 'workouts need'} a confirmed primary source. <Link href="/training?view=import">Review workout sources</Link></p>}
            {sessions.length === 0 ? <p className="performance-empty">No confirmed workouts in this period. Import a FIT, GPX, or TCX file to get started.</p> :
              <ul>
                {sessions.slice(0, 10).map(session => (
                  <li key={session.id}>
                    <div><strong>{session.title}</strong><span>{session.sport.replaceAll('_', ' ')}</span></div>
                    <span>{numbers.format(session.durationSeconds / 60)} min</span>
                    <time dateTime={session.startedAt}>{dateFormat.format(new Date(session.startedAt))} UTC</time>
                  </li>
                ))}
              </ul>}
          </section>
        </>}
      </main>
    </div>
  );
}

async function signOut() {
  'use server';
  const db = await createServerSupabase();
  await db.auth.signOut({ scope: 'local' });
  redirect('/login');
}
