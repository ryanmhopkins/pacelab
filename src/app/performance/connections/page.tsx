import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { revokeToken } from './token-actions';
import { TokenControl } from './token-control';
import '../performance.css';

export const dynamic = 'force-dynamic';

type Token = { id: string; createdAt: string; expiresAt: string };
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function Connections() {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login');

  const [rpc, cookieStore] = await Promise.all([
    db.rpc('manage_mcp_token', { operation: 'list' }),
    cookies(),
  ]);
  const theme = cookieStore.get('pacelab-theme')?.value ?? 'system';
  const tokens: Token[] = Array.isArray(rpc.data) ? rpc.data : [];

  return (
    <div className="performance-shell" data-performance-theme={theme}>
      <header className="performance-header">
        <Link href="/performance" className="performance-brand">pacelab</Link>
        <nav aria-label="Workspace"><Link href="/performance">Overview</Link><Link href="/training">Training</Link><Link href="/performance/connections" aria-current="page">Connections</Link></nav>
      </header>
      <main className="performance-main">
        <div className="performance-intro"><div><h1>MCP connections</h1><p>Share your training totals with a client that supports bearer tokens.</p></div></div>
        <section className="performance-activity mt-6">
          <h2>Read-only access</h2>
          <p>Use <code>/api/mcp</code> on this site and send the token in the <code>Authorization: Bearer</code> header. Tokens expire after 30 days and can be revoked here.</p>
          {rpc.error ? <p role="alert">Access tokens are temporarily unavailable.</p> : <>
            <TokenControl />
            {tokens.length > 0 && <ul aria-label="Active tokens">{tokens.map(token => <li key={token.id}>
              <span>Created {date.format(new Date(token.createdAt))}</span>
              <span>Expires {date.format(new Date(token.expiresAt))}</span>
              <form action={revokeToken}>
                <input type="hidden" name="id" value={token.id} />
                <button className="performance-control">Revoke</button>
              </form>
            </li>)}</ul>}
          </>}
        </section>
      </main>
    </div>
  );
}
