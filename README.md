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

The public home, login and privacy pages are included. The protected dashboard is a placeholder. Vendor routes are starter handlers. OAuth exchange, persistent ingestion and the Garmin callback are pending.
