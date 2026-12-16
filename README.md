# pacelab — Multi-Wearable Workout SaaS Starter

Lean Next.js 15 + Supabase + Hybrid Wearable API starter (Direct Garmin & Google Health/Fitbit + Terra for Apple Health, COROS, Zepp, Suunto).

## 5-Minute Deploy (Before Vendor API Applications)
1. Create a free Supabase project and run `supabase/migrations/001_initial_schema.sql` in the SQL Editor.
2. Copy `.env.example` to `.env.local` and fill in your 3 Supabase keys.
3. Push this folder to a private GitHub repo and click **Import** in Vercel.
4. Once live at `https://your-app.vercel.app`, submit your vendor applications using:
   - Privacy Policy URL: `https://your-app.vercel.app/privacy`
   - Garmin Webhook: `https://your-app.vercel.app/api/webhooks/garmin`
   - Terra Webhook: `https://your-app.vercel.app/api/webhooks/terra`
   - Google Health Callback: `https://your-app.vercel.app/api/auth/google-health/callback`

Use the Next.js framework preset and this package directory as the Vercel root. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY before building for sign-in. Set SUPABASE_SERVICE_ROLE_KEY only on the server. Set the Supabase Auth Site URL to the deployment origin before testing email confirmation. Run npm install followed by npm run build.

The public home, login, and privacy pages are included. The protected workspace uses real account data. Terra activity persistence requires a verified account mapping. Garmin and Google Health onboarding remain pending.

## Health modules

Migration 002 adds private wellness observations and versioned account preferences. Vendor adapters must upsert normalized steps, sleep minutes asleep, and device VO2 max into wellness_observations using the resolved owner's ID. Daily and cumulative step counters must be normalized to their actual reporting windows before ingestion.

Step aggregation partitions timestamped intervals and selects one preferred source per interval. Prorated partial intervals are labelled estimated. Daily summaries are fallback selected-source totals. Gaps remain unfilled. Sleep chooses preferred nonoverlapping sessions and preserves separate naps. VO2 max estimates are selected by source and sport, never averaged.

Training load v1 uses duration in minutes × RPE once per canonical workout. When RPE is missing and measured resting/max HR are provided, an optional pacelab estimate uses duration × (1 + 9 × HR reserve). HR reserve = (average HR − resting HR) / (max HR − resting HR). This is an unvalidated estimate in sRPE-equivalent AU. Missing intensity is unscored. The UI reports coverage and estimated sessions. No injury-risk or readiness prediction is made.

Health cards use real rows by default and offer explicit example data. The original demo dashboard is retained in the repository’s legacy history. The workspace overview uses only resolved, account-owned workouts. Layout, theme and HR settings save to the signed-in account with version conflict detection. Tests run on Node 22.18+ using node --test tests/health.test.mjs.

Motion is independently implemented from the rounded monochrome charts at https://amicro.dev/mono-charts and panel/modal/layout patterns at https://transitions.dev with reduced-motion support.

## Performance workspace

The signed-in workspace opens at `/performance` and the existing `/dashboard` URL redirects there. Use `/training` for the saved training calendar, wellness check-ins, and FIT, GPX, or TCX imports.

Remote MCP clients that accept custom bearer credentials can use `/api/mcp`. Create a 30-day read-only token at `/performance/connections` and set `Authorization: Bearer <token>`. The only tool available is `get_training_summary`, which accepts `days` of 7 or 30. See [the development log](docs/DEVELOPMENT_LOG.md) for verification and release status.

## Checks

Run the existing Node test suites with `node --test tests/*.test.mjs`. To run the isolation and migration checks on a throwaway PostgreSQL-compatible instance, make `@electric-sql/pglite@0.3.16` available to Node or set `PACELAB_PGLITE_MODULE` to its local JavaScript entry point, then run `node tests/database/verify.mjs`.
