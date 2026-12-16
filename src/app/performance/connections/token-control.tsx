'use client';

import { useActionState } from 'react';
import { createToken } from './token-actions';

export function TokenControl() {
  const [state, dispatch, pending] = useActionState(createToken, { token: '', error: '' });

  return (
    <form action={dispatch} className="mt-5 grid justify-items-start gap-3">
      <button className="performance-control" disabled={pending}>{pending ? 'Creating…' : 'Create access token'}</button>
      {state.error && <p role="alert">{state.error}</p>}
      {state.token && <label className="grid w-full gap-2">
        Copy this token now. It’s shown once.
        <input aria-label="New access token" value={state.token} readOnly className="performance-control font-mono" />
      </label>}
    </form>
  );
}
