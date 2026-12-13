import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6">
      <h1 className="text-6xl font-bold tracking-tighter">pacelab<span className="text-accent">.</span></h1>
      <p className="mt-5 max-w-md text-xl text-ink-secondary">One training calendar for workouts recorded across your wearables.</p>
      <nav aria-label="Account and privacy" className="mt-8 flex items-center gap-6">
        <Link className="rounded-full bg-accent px-6 py-3 font-semibold text-white hover:bg-accent-hover" href="/login">Sign in</Link>
        <Link className="text-sm text-ink-secondary underline" href="/privacy">Privacy policy</Link>
      </nav>
    </main>
  );
}
