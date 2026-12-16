export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#F3F6FD] text-[#1E2433] py-16 px-6">
      <article className="max-w-2xl mx-auto rounded-3xl bg-white border border-[#E4EAF6] p-8 space-y-5">
        <h1 className="text-2xl font-bold tracking-tight">
          pacelab<span className="text-[#3B66F5]">.</span> Privacy Policy
        </h1>
        <p className="text-sm text-[#5D6B82]">Effective Date: December 2026</p>
        <section className="space-y-2 text-sm leading-relaxed text-[#3B4457]">
          <h2 className="font-semibold text-[#1E2433]">1. Wearable Data We Access</h2>
          <p>
            pacelab stores uploaded workout files, training plans, daily wellness entries, goals, experiment records, and account preferences. When a wearable connection is available and you link it, pacelab uses the provider’s account identifier to connect activity records to your account.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">2. No Sale or Third-Party Advertising</h2>
          <p>
            pacelab does not sell health or fitness data or share it with advertisers or data brokers.
            Supabase stores account data and uploaded workouts, and Vercel hosts the application.
            Uploaded files are private to the account that imported them.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">3. Analyst reports and MCP access</h2>
          <p>
            When AI reports are available, each request asks for permission to send workout counts, duration,
            distance coverage, and sport totals to OpenAI. Generated reports are saved to your account.
            An MCP token gives the client you choose access to aggregate training totals. Revoke access or view token expiration in Connections.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">4. Payments and account controls</h2>
          <p>
            When Pro checkout is available, Stripe processes payments. pacelab stores the billing identifiers and subscription status used to manage access. Self-serve account deletion, removal of original workout files, and connected-device disconnection are still in development.
          </p>
        </section>
      </article>
    </main>
  );
}
