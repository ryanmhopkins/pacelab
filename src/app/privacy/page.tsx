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
            When you explicitly connect a wearable provider (including Garmin Connect, Google Health / Fitbit,
            Apple Health, COROS, Suunto, or Zepp), pacelab ingests only the workout, heart rate, sleep, and
            activity telemetry you authorize in order to aggregate your sessions, resolve dual-device overlaps,
            and display personal training progress.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">2. No Sale or Third-Party Advertising</h2>
          <p>
            pacelab never sells, rents, or shares your health or fitness data with advertisers, data brokers,
            or third parties. Access tokens are stored encrypted and used solely to sync your account.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">3. Disconnection &amp; Deletion</h2>
          <p>
            You may disconnect any wearable provider or permanently delete your pacelab account and all
            associated raw `.FIT` files and telemetry at any time from your account settings.
          </p>
        </section>
      </article>
    </main>
  );
}
