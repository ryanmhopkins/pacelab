import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login', '/privacy', '/auth/confirm', '/api/webhooks', '/api/auth', '/api/mcp'];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  let response = NextResponse.next({ request });
  if (path === '/' || PUBLIC_PATHS.some(route => path === route || path.startsWith(route + '/'))) {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          const refreshed = NextResponse.next({ request });
          for (const cookie of response.cookies.getAll()) refreshed.cookies.set(cookie);
          for (const { name, value, options } of cookiesToSet) refreshed.cookies.set(name, value, options);
          response = refreshed;
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const denied = path.startsWith('/api/')
      ? NextResponse.json({ error: 'Sign in required' }, { status: 401 })
      : NextResponse.redirect(new URL('/login', request.url));
    for (const cookie of response.cookies.getAll()) denied.cookies.set(cookie);
    denied.headers.set('Cache-Control', 'private, no-store');
    return denied;
  }

  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
