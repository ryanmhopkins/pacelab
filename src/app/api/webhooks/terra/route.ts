import { createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { normalizeTerraActivities } from '@/lib/wearables/adapters/terra';

export const runtime = 'nodejs';

function verifySignature(body: Buffer, header: string, secret: string) {
  const parts = new URLSearchParams(header.split(',').map(part => part.trim()).join('&'));
  const timestamps = parts.getAll('t');
  const time = timestamps[0];
  if (timestamps.length !== 1 || !/^\d{10}$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 300) {
    return false;
  }

  const expected = createHmac('sha256', secret).update(time + '.').update(body).digest();
  return parts.getAll('v1').some(signature => /^[0-9a-f]{64}$/i.test(signature) &&
    timingSafeEqual(expected, Buffer.from(signature, 'hex')));
}

export async function POST(request: Request) {
  const secret = process.env.TERRA_WEBHOOK_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !serviceKey || !url) {
    return Response.json({ error: 'Terra sync is not configured' }, { status: 503 });
  }

  const signature = request.headers.get('terra-signature');
  if (!signature) return Response.json({ error: 'Missing signature' }, { status: 401 });

  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 4 * 1024 * 1024) return Response.json({ error: 'Delivery exceeds 4 MB' }, { status: 413 });
  if (!verifySignature(body, signature, secret)) return Response.json({ error: 'Invalid signature' }, { status: 401 });

  let normalized;
  try {
    const event = JSON.parse(body.toString('utf8'));
    if (!event || typeof event !== 'object' || Array.isArray(event)) throw new Error('Invalid event');
    if (event.type !== 'activity') return Response.json({ ok: true, ignored: true });
    normalized = normalizeTerraActivities(event);
  } catch {
    return Response.json({ error: 'Invalid activity delivery' }, { status: 422 });
  }
  if (normalized.activities.length === 0) return Response.json({ ok: true, received: 0 });

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc('ingest_wearable_activities', {
    integration_id: 'terra',
    provider_id: normalized.provider,
    external_owner: normalized.externalOwner,
    activities: normalized.activities,
  });
  if (error || !data) return Response.json({ error: 'Wearable activity could not be saved' }, { status: 503 });
  if (!data.linked) return Response.json({ error: 'Terra account is not linked' }, { status: 409 });

  return Response.json({ ok: true, inserted: data.inserted, updated: data.updated, duplicateCandidates: data.duplicateCandidates });
}
