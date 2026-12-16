'use client';

import { useActionState } from 'react';
import { billingAction } from './actions';

export function BillingControl({ canUpgrade }: { canUpgrade: boolean }) {
  const [status, submit, pending] = useActionState(billingAction, '');
  return <form action={submit} className="mt-4 flex flex-wrap gap-3">
    {canUpgrade && <button name="operation" value="checkout" className="performance-primary" disabled={pending}>Upgrade to Pro</button>}
    <button name="operation" value="portal" className="performance-control" disabled={pending}>Manage billing</button>
    {status && <p role="status" className="w-full">{status}</p>}
  </form>;
}
