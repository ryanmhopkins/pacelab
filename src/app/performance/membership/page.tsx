import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { billingConfig, membership } from '@/lib/performance/billing';
import { BillingControl } from './billing-control';
import '../performance.css';

export const dynamic = 'force-dynamic';

export default async function Membership() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const config = billingConfig();
  const [tier, cookieStore] = await Promise.all([
    config ? membership(db, user.id, config.live).catch(() => null) : Promise.resolve('free'),
    cookies(),
  ]);

  return <div className="performance-shell" data-performance-theme={cookieStore.get('pacelab-theme')?.value ?? 'system'}>
    <header className="performance-header">
      <Link href="/performance" className="performance-brand">pacelab</Link>
      <nav aria-label="Workspace"><Link href="/performance">Overview</Link><Link href="/performance/membership" aria-current="page">Membership</Link></nav>
    </header>
    <main className="performance-main">
      <div className="performance-intro"><div><h1>Membership</h1><p>{tier ? 'Your plan is ' + (tier === 'pro' ? 'Pro.' : 'Free.') : 'Your plan could not be loaded.'}</p></div></div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="performance-activity">
          <h2>Free</h2><p>Training overview, workout imports, calendar, goals, experiments, and read-only MCP access.</p>
        </section>
        <section className="performance-activity">
          <h2>Pro</h2><p>$19 per month</p><p>Includes the Free plan and AI performance reports.</p>
          {config && tier ? <BillingControl canUpgrade={tier === 'free'} /> : <p>Checkout is currently unavailable.</p>}
          {config && !config.live && <p>Sandbox checkout uses test payments.</p>}
        </section>
      </div>
    </main>
  </div>;
}
