import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { createServerSupabase } from '@/lib/supabase/server';

const modes = ['sandbox', 'live'];
type BillingConfig = { key: string; webhookSecret: string; price: string; origin: string; live: boolean };

export function billingConfig(): BillingConfig | null {
  const mode = process.env.PACELAB_BILLING_MODE;
  const key = process.env.PACELAB_STRIPE_KEY;
  const webhookSecret = process.env.PACELAB_STRIPE_WEBHOOK_SECRET;
  const price = process.env.PACELAB_STRIPE_PRO_PRICE;
  const app = process.env.NEXT_PUBLIC_APP_URL;
  if (!mode || !modes.includes(mode) || !key || !webhookSecret || !price?.startsWith('price_') || !app || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const live = mode === 'live';
  if (!key.startsWith(live ? 'rk_live_' : 'rk_test_')) return null;
  try {
    const origin = new URL(app);
    if (origin.protocol !== 'https:' && (live || origin.hostname !== 'localhost')) return null;
    return { key, webhookSecret, price, origin: origin.origin, live };
  } catch {
    return null;
  }
}

export function billingWorker() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function stripe<T>(config: BillingConfig, path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<T> {
  const requestHeaders = new Headers({ Authorization: 'Bearer ' + config.key, 'Stripe-Version': '2026-11-18.endive' });
  if (idempotencyKey) requestHeaders.set('Idempotency-Key', idempotencyKey);
  const response = await fetch('https://api.stripe.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: requestHeaders,
    body,
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Stripe request failed');
  return response.json() as Promise<T>;
}

export function stripeSignature(body: Buffer, header: string, secret: string) {
  const values = new URLSearchParams(header.split(',').map(value => value.trim()).join('&'));
  const timestamps = values.getAll('t');
  const timestamp = timestamps[0];
  if (timestamps.length !== 1 || !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const signature = createHmac('sha256', secret).update(timestamp + '.').update(body).digest();
  return values.getAll('v1').some(value => /^[0-9a-f]{64}$/i.test(value) && timingSafeEqual(signature, Buffer.from(value, 'hex')));
}

export function checkoutTag(attempt: string) {
  return 'pacelab-' + Array.from(createHash('sha256').update(attempt).digest().subarray(0, 8), n => String.fromCharCode(97 + n % 26)).join('');
}

export async function membership(db: Awaited<ReturnType<typeof createServerSupabase>>, userId: string, live: boolean) {
  const result = await db.from('billing_subscriptions').select('status,period_ends_at')
    .eq('user_id', userId).eq('is_live', live).in('status', ['active', 'trialing'])
    .gt('period_ends_at', new Date().toISOString()).limit(1).maybeSingle();
  if (result.error) throw new Error('Membership could not be loaded');
  return result.data ? 'pro' : 'free';
}
