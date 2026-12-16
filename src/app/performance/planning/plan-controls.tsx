'use client';

import { useActionState } from 'react';
import { finishPlanItem, savePlanItem } from './actions';

type Mode = 'goal' | 'experiment';

export function CreatePlanItem({ mode }: { mode: Mode }) {
  const [status, submit, pending] = useActionState(savePlanItem, '');

  return <form action={submit} className="mt-3 grid gap-3">
    <input type="hidden" name="mode" value={mode} />
    <label className="grid gap-1">Title<input name="title" required maxLength={140} className="performance-control" /></label>
    <label className="grid gap-1">{mode === 'goal' ? 'Target date' : 'End date'}
      <input name="date" type="date" required className="performance-control" />
    </label>
    {mode === 'experiment' && <>
      <label className="grid gap-1">Hypothesis<textarea name="hypothesis" required maxLength={600} className="performance-control" /></label>
      <label className="grid gap-1">Metric to track<input name="metric" required maxLength={140} className="performance-control" /></label>
    </>}
    <button className="performance-primary justify-self-start" disabled={pending}>{pending ? 'Saving…' : 'Add ' + mode}</button>
    {status && <p role="status">{status}</p>}
  </form>;
}

export function FinishPlanItem({ id, mode }: { id: string; mode: Mode }) {
  const [status, submit, pending] = useActionState(finishPlanItem, '');

  return <form action={submit} className="mt-3 grid gap-2">
    <input type="hidden" name="mode" value={mode} />
    <input type="hidden" name="id" value={id} />
    {mode === 'experiment' && <label className="grid gap-1">Outcome<textarea name="outcome" required maxLength={600} className="performance-control" /></label>}
    <button className="performance-control justify-self-start" disabled={pending}>{pending ? 'Saving…' : mode === 'goal' ? 'Mark complete' : 'Save outcome'}</button>
    {status && <p role="status">{status}</p>}
  </form>;
}
