import { NextResponse, type NextRequest } from 'next/server';

export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/performance', request.url), {
    status: 307,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
