'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [msg, setMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const supabase = createClient();
    const { error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    if (error) setMsg(error.message);
    else if (mode === 'signup') setMsg('Check your email to confirm your pacelab account.');
    else window.location.href = '/performance';
  }

  return (
    <main className="min-h-screen bg-[#F3F6FD] flex items-center justify-center p-6 text-[#1E2433]">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E4EAF6] p-8 shadow-sm">
        <div className="text-2xl font-bold tracking-tight lowercase mb-1">
          pacelab<span className="text-[#3B66F5]">.</span>
        </div>
        <p className="text-sm text-[#5D6B82] mb-6">
          {mode === 'signin' ? 'Sign in to your performance workspace.' : 'Create your pacelab account.'}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E9] px-4 py-2.5 text-sm outline-none focus:border-[#3B66F5]"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E9] px-4 py-2.5 text-sm outline-none focus:border-[#3B66F5]"
          />
          {msg && <p className="text-xs text-[#3B66F5]">{msg}</p>}
          <button
            type="submit"
            className="w-full rounded-full bg-[#3B66F5] py-2.5 text-sm font-semibold text-white hover:bg-[#2E55DC]"
          >
            {mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
        <button
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
          className="mt-5 w-full text-center text-xs text-[#5D6B82] hover:text-[#3B66F5]"
        >
          {mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}
        </button>
      </div>
    </main>
  );
}
