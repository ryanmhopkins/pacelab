import { billingConfig, billingWorker, stripe, stripeSignature } from '@/lib/performance/billing';

export const runtime = 'nodejs';

const subscriptionEvents = new Set(['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
  'customer.subscription.paused', 'customer.subscription.resumed']);
const invoiceEvents = new Set(['invoice.paid', 'invoice.payment_failed']);
const riskEvents = new Set(['charge.dispute.created', 'charge.refunded', 'radar.early_fraud_warning.created']);

type Event = {
  id?: string; type?: string; livemode?: boolean;
  data?: { object?: { id?: string; subscription?: string; parent?: { subscription_details?: { subscription?: string } } } };
};
type Subscription = {
  id: string; livemode: boolean; customer: string; status: string;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
};

export async function POST(request: Request) {
  const config = billingConfig();
  if (!config) return Response.json({ error: 'Billing is not configured' }, { status: 503 });
  const header = request.headers.get('stripe-signature');
  if (!header) return Response.json({ error: 'Missing signature' }, { status: 401 });
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 1024 * 1024) return Response.json({ error: 'Event exceeds 1 MB' }, { status: 413 });
  if (!stripeSignature(body, header, config.webhookSecret)) return Response.json({ error: 'Invalid signature' }, { status: 401 });

  let event: Event;
  try {
    event = JSON.parse(body.toString('utf8'));
  } catch {
    return Response.json({ error: 'Invalid event' }, { status: 400 });
  }
  if (!event || typeof event.id !== 'string' || typeof event.type !== 'string' || event.livemode !== config.live) {
    return Response.json({ error: 'Unexpected Stripe event' }, { status: 400 });
  }

  const object = event.data?.object;
  if (riskEvents.has(event.type)) {
    if (typeof object?.id !== 'string') return Response.json({ error: 'Missing risk event object' }, { status: 400 });
    const record = await billingWorker().from('billing_risk_events').upsert({
      stripe_event_id: event.id, event_type: event.type, stripe_object_id: object.id, is_live: config.live,
    }, { onConflict: 'stripe_event_id', ignoreDuplicates: true });
    return record.error ? Response.json({ error: 'Risk event could not be saved' }, { status: 503 }) : Response.json({ received: true });
  }

  const subscriptionId = subscriptionEvents.has(event.type) ? object?.id :
    invoiceEvents.has(event.type) ? object?.parent?.subscription_details?.subscription ?? object?.subscription : null;
  if (typeof subscriptionId !== 'string' || !/^sub_[a-zA-Z0-9]+$/.test(subscriptionId)) return Response.json({ received: true });

  try {
    const observed = new Date().toISOString();
    const current = await stripe<Subscription>(config, 'subscriptions/' + subscriptionId);
    if (current.livemode !== config.live || current.id !== subscriptionId ||
      typeof current.customer !== 'string' || typeof current.status !== 'string') throw new Error('Invalid subscription');
    const line = current.items?.data?.find(item => item.price?.id === config.price);
    const end = line?.current_period_end;
    const result = await billingWorker().rpc('record_billing_subscription', {
      subscription_id: current.id, customer_id: current.customer, live_mode: config.live,
      subscription_status: line ? current.status : 'outside_plan',
      period_end: typeof end === 'number' && Number.isFinite(end) ? new Date(end * 1000).toISOString() : null,
      observed,
    });
    if (result.error) throw new Error('Billing sync failed');
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: 'Subscription could not be synchronized' }, { status: 503 });
  }
}
