import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ error: 'Google Health authorization is pending provider setup and token exchange.' }, { status: 503 });
}
