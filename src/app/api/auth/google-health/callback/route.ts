import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const error = req.nextUrl.searchParams.get('error');

  if (error || !code) {
    return NextResponse.redirect(new URL(`/devices?error=${error || 'missing_code'}`, req.url));
  }

  // Exchange OAuth2 code at https://oauth2.googleapis.com/token using
  // GOOGLE_HEALTH_CLIENT_ID & GOOGLE_HEALTH_CLIENT_SECRET and store tokens in connected_devices.
  return NextResponse.redirect(new URL('/devices?connected=fitbit', req.url));
}
