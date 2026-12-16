import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { CreatePlanItem, FinishPlanItem } from './plan-controls';
import '../performance.css';

export const dynamic = 'force-dynamic';
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const displayDate = (date: string) => dateFormat.format(new Date(date + 'T12:00:00Z'));

export default async function Planning() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const [goals, experiments, cookieStore] = await Promise.all([
    db.from('performance_goals').select('id,title,target_date,completed_at').eq('user_id', user.id)
      .order('target_date', { ascending: false }).order('id').limit(100),
    db.from('performance_experiments').select('id,title,hypothesis,metric,ends_on,outcome').eq('user_id', user.id)
      .order('ends_on', { ascending: false }).order('id').limit(100),
    cookies(),
  ]);

  return <div className="performance-shell" data-performance-theme={cookieStore.get('pacelab-theme')?.value ?? 'system'}>
    <header className="performance-header">
      <Link href="/performance" className="performance-brand">pacelab</Link>
      <nav aria-label="Workspace"><Link href="/performance">Overview</Link><Link href="/training">Training</Link><Link href="/performance/planning" aria-current="page">Planning</Link></nav>
    </header>
    <main className="performance-main">
      <div className="performance-intro"><div><h1>Goals and experiments</h1><p>Set a target or record a training change and its outcome.</p></div><Link className="performance-primary" href="/training">Training calendar</Link></div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="performance-activity">
          <h2>Goals</h2>
          <CreatePlanItem mode="goal" />
          {goals.error ? <p role="alert">Goals could not be loaded.</p> : goals.data.map(goal => <article key={goal.id} className="mt-4 border-t border-current/10 pt-4">
            <h3 className="break-words font-semibold">{goal.title}</h3>
            <p>{goal.completed_at ? 'Completed' : 'Due ' + displayDate(goal.target_date)}</p>
            {!goal.completed_at && <FinishPlanItem id={goal.id} mode="goal" />}
          </article>)}
        </section>
        <section className="performance-activity">
          <h2>Experiments</h2>
          <CreatePlanItem mode="experiment" />
          {experiments.error ? <p role="alert">Experiments could not be loaded.</p> : experiments.data.map(experiment => <article key={experiment.id} className="mt-4 break-words border-t border-current/10 pt-4">
            <h3 className="font-semibold">{experiment.title}</h3>
            <p>Ends {displayDate(experiment.ends_on)}</p>
            <p>{experiment.hypothesis}</p>
            <p>Metric · {experiment.metric}</p>
            {experiment.outcome ? <p>Outcome · {experiment.outcome}</p> : <FinishPlanItem id={experiment.id} mode="experiment" />}
          </article>)}
        </section>
      </div>
    </main>
  </div>;
}
