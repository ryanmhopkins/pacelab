import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { normalizeTerraActivities, type TerraActivityPayload } from '@/lib/wearables/adapters/terra';

function verifyTerraSignature(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${parts.t}.${rawBody}`)
    .digest('hex');
  if (!/^\d+$/.test(parts.t) || Math.abs(Date.now()/1000-Number(parts.t))>300 || !/^[a-f0-9]{64}$/i.test(parts.v1)) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const sig = req.headers.get('terra-signature');
  const secret = process.env.TERRA_WEBHOOK_SECRET || '';

  if (!secret) return NextResponse.json({ error: 'Terra webhook is not configured' }, { status: 503 });
  if (!verifyTerraSignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: 'Invalid Terra signature' }, { status: 401 });
  }

  let payload: TerraActivityPayload & { type?: string };
  try { payload = JSON.parse(rawBody); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (payload.type !== 'activity' || !Array.isArray(payload.data)) {
    return NextResponse.json({ ok: true, ignored: payload.type ?? 'unknown' });
  }

  const normalized = normalizeTerraActivities(payload);
  return NextResponse.json({ error: 'Persistent Terra ingestion is pending provider payload verification', normalized: normalized.length }, { status: 503 });
}
