import { NextResponse, type NextRequest } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const emailToken = request.nextUrl.searchParams.get('type') === 'email';
  const db = await createServerSupabase();
  let confirmed = false;

  if (code && !tokenHash) {
    const result = await db.auth.exchangeCodeForSession(code);
    confirmed = !result.error;
  } else if (tokenHash && emailToken && !code) {
    const result = await db.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
    confirmed = !result.error;
  }

  return NextResponse.redirect(new URL(confirmed ? '/performance' : '/login?confirmation=failed', request.url), {
    status: 303,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
