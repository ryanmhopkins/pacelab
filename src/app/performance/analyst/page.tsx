import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { billingConfig, membership } from '@/lib/performance/billing';
import { analystConfig } from '@/lib/performance/analyst';
import { deleteReport } from './actions';
import { ReportControl } from './report-control';
import '../performance.css';

export const dynamic = 'force-dynamic';
const time = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function Analyst() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');
  const billing = billingConfig();
  const [reports, cookieStore, tier] = await Promise.all([
    db.from('performance_reports').select('id,analysis,created_at')
      .eq('user_id', user.id).eq('status', 'ready').order('created_at', { ascending: false }).limit(20),
    cookies(),
    billing ? membership(db, user.id, billing.live).catch(() => null) : Promise.resolve(null),
  ]);

  return <div className="performance-shell" data-performance-theme={cookieStore.get('pacelab-theme')?.value ?? 'system'}>
    <header className="performance-header">
      <Link href="/performance" className="performance-brand">pacelab</Link>
      <nav aria-label="Workspace"><Link href="/performance">Overview</Link><Link href="/performance/analyst" aria-current="page">Analyst</Link></nav>
    </header>
    <main className="performance-main">
      <div className="performance-intro"><div><h1>Performance analyst</h1><p>Review your recorded training over seven and thirty days.</p></div></div>
      <section className="performance-activity mt-6">
        <h2>New report</h2>
        <p>The report uses workout counts, duration, distance coverage, and sport totals.</p>
        {analystConfig() && tier === 'pro' ? <ReportControl /> : billing && tier === 'free'
          ? <p><Link href="/performance/membership">Choose Pro</Link> to generate reports.</p>
          : <p>AI report generation is currently unavailable.</p>}
      </section>
      <section className="performance-activity mt-4">
        <h2>Saved reports</h2>
        {reports.error ? <p role="alert">Saved reports could not be loaded.</p> : !reports.data.length ? <p>Reports appear here after you generate them.</p> :
          reports.data.map(report => <article key={report.id} className="mt-5 border-t border-current/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3>Report · {time.format(new Date(report.created_at))} UTC</h3>
              {Date.parse(report.created_at) < Date.now() - 6 * 60 * 60 * 1000 && <form action={deleteReport}>
                <input type="hidden" name="id" value={report.id} />
                <button className="performance-control" aria-label={'Delete report from ' + time.format(new Date(report.created_at))}>Delete</button>
              </form>}
            </div>
            <p className="whitespace-pre-wrap">{report.analysis}</p>
          </article>)}
      </section>
    </main>
  </div>;
}
