import Link from 'next/link';
export default function Home() {
 return <main className="mx-auto min-h-screen max-w-5xl px-6 py-10">
 <header className="flex items-center justify-between"><span className="text-2xl font-bold tracking-tight">pacelab</span><Link href="/login" className="text-sm">Sign in</Link></header>
 <section className="py-24 md:py-32"><p className="text-sm font-semibold text-accent">PERSONAL PERFORMANCE INTELLIGENCE</p><h1 className="mt-5 max-w-3xl text-5xl font-bold tracking-tighter md:text-7xl">Become more capable.</h1><p className="mt-6 max-w-xl text-xl text-ink-secondary">One place for your training, recovery and fitness data. Built to help you understand your progress.</p><Link href="/login" className="mt-8 inline-block rounded-full bg-accent px-6 py-3 font-semibold text-white">Get started</Link></section>
 <section className="grid gap-8 border-t border-current/10 py-10 md:grid-cols-3">{[['Connect','Bring your workout history together.'],['Understand','Explore consistent performance metrics.'],['Improve','Work toward meaningful personal goals.']].map(([title,description])=><article key={title}><h2 className="text-xl font-semibold">{title}</h2><p className="mt-2 text-ink-secondary">{description}</p></article>)}</section>
 <section className="border-t border-current/10 py-10"><h2 className="text-xl font-semibold">Start with your workout history</h2><p className="mt-2 text-ink-secondary">Import FIT, GPX, or TCX workouts, plan training, and share training totals with a read-only MCP client.</p></section>
 <footer className="py-8 text-sm text-ink-secondary"><Link href="/privacy">Privacy policy</Link></footer></main>;
}
