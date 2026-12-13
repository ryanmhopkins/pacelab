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
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const sig = req.headers.get('terra-signature');
  const secret = process.env.TERRA_WEBHOOK_SECRET || '';

  if (secret && !verifyTerraSignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: 'Invalid Terra signature' }, { status: 401 });
  }

  const payload = JSON.parse(rawBody) as TerraActivityPayload & { type?: string };
  if (payload.type !== 'activity' || !Array.isArray(payload.data)) {
    return NextResponse.json({ ok: true, ignored: payload.type ?? 'unknown' });
  }

  const normalized = normalizeTerraActivities(payload);
  return NextResponse.json({ ok: true, provider: payload.user?.provider, ingested: normalized.length });
}
