import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '../../lib/supabase/server';

export const dynamic = 'force-dynamic';
export default async function Performance() {
 const db = await createServerSupabase();
 const {data:{user}} = await db.auth.getUser();
 if (!user) redirect('/login');
 const since = new Date(Date.now()-7*86400000).toISOString();
 const {data, error} = await db.from('workout_groups').select('id,title,sport_slug,started_at,ended_at').eq('user_id',user.id).eq('resolved',true).gte('started_at',since).lte('started_at',new Date().toISOString()).order('started_at',{ascending:false});
 const rows = data ?? [];
 const minutes = Math.round(rows.reduce((sum,r)=>sum+Math.max(0,Date.parse(r.ended_at)-Date.parse(r.started_at)),0)/60000);
 return <main className="mx-auto max-w-5xl px-6 py-10">
 <header className="flex items-center justify-between"><Link href="/" className="text-2xl font-bold">pacelab</Link><Link href="/dashboard" className="text-sm">Existing workspace</Link></header>
 <h1 className="mt-12 text-4xl font-bold tracking-tight">Performance overview</h1><p className="mt-2 text-ink-secondary">Your recorded training over the last seven days.</p>
 {error ? <p role="alert" className="mt-8">Training data could not be loaded. Please try again.</p> : <>
 <div className="mt-8 grid gap-4 sm:grid-cols-3">{[['Sessions',rows.length],['Elapsed minutes',minutes],['Sports',new Set(rows.map(r=>r.sport_slug)).size]].map(([label,value])=><section key={label} className="rounded-xl border border-current/10 p-5"><p className="text-sm text-ink-secondary">{label}</p><p className="mt-3 text-3xl font-semibold">{value}</p></section>)}</div>
 <h2 className="mt-10 text-xl font-semibold">Recent activities</h2>
 {rows.length===0 ? <p className="mt-4 text-ink-secondary">No resolved workouts in this period.</p> : <ul className="mt-4 divide-y divide-current/10">{rows.map(r=><li key={r.id} className="flex justify-between gap-4 py-4"><span>{r.title}<span className="ml-3 text-sm text-ink-secondary">{r.sport_slug}</span></span><time dateTime={r.started_at}>{r.started_at.slice(0,10)} UTC</time></li>)}</ul>}
 </>}
 </main>;
}
