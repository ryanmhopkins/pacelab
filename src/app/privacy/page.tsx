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
            pacelab stores workout files you upload, manual training plans, daily wellness entries, and account preferences. Wearable authorization and automatic synchronization are in development. Example dashboard readings are labelled as example data.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">2. No Sale or Third-Party Advertising</h2>
          <p>
            pacelab never sells, rents, or shares your health or fitness data with advertisers, data brokers,
            or third parties. Uploaded files are stored in private account-scoped storage. Wearable token exchange and storage are pending implementation.
          </p>
          <h2 className="font-semibold text-[#1E2433] pt-2">3. Disconnection &amp; Deletion</h2>
          <p>
            Account deletion, file deletion, and connected-device disconnection controls are scheduled for a future update.
          </p>
        </section>
      </article>
    </main>
  );
}
