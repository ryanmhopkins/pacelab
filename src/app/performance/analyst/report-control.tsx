'use client';

import { useActionState } from 'react';
import { generateReport } from './actions';

export function ReportControl() {
  const [status, submit, pending] = useActionState(generateReport, '');

  return <form action={submit} className="mt-4 grid justify-items-start gap-3">
    <label className="flex items-start gap-2"><input type="checkbox" name="consent" required className="mt-1" />
      Let OpenAI analyze my workout totals to generate this report.
    </label>
    <button className="performance-primary" disabled={pending}>{pending ? 'Generating…' : 'Generate report'}</button>
    {status && <p role="status">{status}</p>}
  </form>;
}
