'use server';

import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { billingConfig, billingWorker, checkoutTag, stripe } from '@/lib/performance/billing';

type Price = {
  active: boolean; livemode: boolean; currency: string; unit_amount: number; billing_scheme: string;
  recurring?: { interval: string; interval_count: number; usage_type: string };
};
type RedirectSession = { url?: string; status?: string };

function destination(result: RedirectSession, host: string) {
  const url = new URL(result.url ?? '');
  if (url.protocol !== 'https:' || url.hostname !== host || url.username || url.password) throw new Error('Invalid checkout destination');
  return url.href;
}

export async function billingAction(_state: string, form: FormData) {
  const app = await createServerSupabase();
  const { data: { user } } = await app.auth.getUser();
  if (!user) return 'Sign in to manage your membership.';
  const config = billingConfig();
  if (!config) return 'Checkout is currently unavailable.';
  const worker = billingWorker();
  const operation = form.get('operation');
  if (operation !== 'checkout' && operation !== 'portal') return 'Choose a billing action.';

  let redirectTo: string;
  try {
    const lookup = await worker.from('billing_customers').select('stripe_customer_id')
      .eq('user_id', user.id).eq('is_live', config.live).maybeSingle();
    if (lookup.error) throw new Error('Billing account is unavailable');
    let customer = lookup.data?.stripe_customer_id;

    if (operation === 'portal') {
      if (!customer) return 'Your account has no billing profile yet.';
      const portal = await stripe<RedirectSession>(config, 'billing_portal/sessions', new URLSearchParams({
        customer, return_url: config.origin + '/performance/membership',
      }));
      redirectTo = destination(portal, 'billing.stripe.com');
    } else {
      const price = await stripe<Price>(config, 'prices/' + encodeURIComponent(config.price));
      if (!price.active || price.livemode !== config.live || price.currency !== 'usd' || price.unit_amount !== 1900 ||
        price.billing_scheme !== 'per_unit' || price.recurring?.interval !== 'month' ||
        price.recurring.interval_count !== 1 || price.recurring.usage_type !== 'licensed') {
        return 'The monthly Pro price is currently unavailable.';
      }
      if (!customer) {
        const created = await stripe<{ id: string }>(config, 'customers',
          new URLSearchParams({ 'metadata[pacelab_user_id]': user.id }), 'pacelab-customer-' + user.id);
        const saved = await worker.from('billing_customers').upsert(
          { user_id: user.id, is_live: config.live, stripe_customer_id: created.id },
          { onConflict: 'user_id,is_live', ignoreDuplicates: true },
        );
        if (saved.error) throw new Error('Could not save billing account');
        const winner = await worker.from('billing_customers').select('stripe_customer_id')
          .eq('user_id', user.id).eq('is_live', config.live).single();
        if (winner.error || !winner.data) throw new Error('Billing account is unavailable');
        customer = winner.data.stripe_customer_id;
      }

      const attempt = await worker.rpc('reserve_billing_checkout', { owner_id: user.id, live_mode: config.live });
      if (attempt.error) throw new Error('Checkout could not be reserved');
      if (!attempt.data) return 'Manage your existing subscription in the billing portal.';
      const session = await stripe<RedirectSession>(config, 'checkout/sessions', new URLSearchParams({
        mode: 'subscription', customer,
        'line_items[0][price]': config.price, 'line_items[0][quantity]': '1',
        success_url: config.origin + '/performance/membership?checkout=received',
        cancel_url: config.origin + '/performance/membership',
        expires_at: String(attempt.data.expiresAt),
        integration_identifier: checkoutTag(attempt.data.id),
      }), 'pacelab-checkout-' + attempt.data.id);
      if (session.status === 'complete') return 'Checkout is complete. Refresh shortly to see your membership.';
      redirectTo = destination(session, 'checkout.stripe.com');
    }
  } catch {
    return 'Billing is temporarily unavailable. Try again later.';
  }

  redirect(redirectTo);
}
