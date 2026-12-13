import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json({ error: 'Garmin ingestion awaits approved credentials and verified provider authentication.' }, { status: 503 });
}
