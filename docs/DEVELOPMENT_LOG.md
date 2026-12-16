# pacelab development log

## December 15, 2026

Started from main at `7fb1ca0`. The existing repository already contained a real-data overview, workout file imports, a saved training calendar, wellness check-ins, and deterministic training calculations. The legacy HTML dashboard was still the sign-in destination. Garmin, Google Health, and Terra endpoints had not completed end-to-end sync.

| Area | Status | Evidence |
| --- | --- | --- |
| Performance workspace | Implemented | Sign-in and the old dashboard URL open the protected overview. It uses recorded canonical workouts, reports distance coverage, and links to training, recovery, import, and MCP connections. Theme selection supports system, light, and dark. |
| Health data boundaries | Applied and verified | Supabase validated three same-owner foreign keys. Direct authenticated reads of provider secrets and anonymous token management are denied. File import now verifies a private source object before the existing commit and deduplication transaction. No application rows were deleted or backfilled. |
| Read-only MCP | Implemented and database-tested | Streamable HTTP JSON-RPC at `/api/mcp` lists one tool, `get_training_summary`. The tool shares only 7- or 30-day workout aggregates. The account settings create one-time-displayed, revocable bearer tokens. Token verification is scoped to the account in PostgreSQL. OAuth discovery and ChatGPT connector onboarding are pending. |
| Wearables | Storage implemented and tested | Signed Terra activity deliveries resolve a verified provider-account mapping and commit as a batch. Stable provider identities update on delivery retry. High-overlap workout candidates can be confirmed or separated, and both source records are retained. Live Terra onboarding, vendor verification, direct Garmin, and Google Health sync remain pending. |
| Planning | Implemented and database-tested | Account owners can save goals, mark them complete, and record experiment hypotheses, measurements to track, and outcomes. Existing structured plans and the training calendar are available. |
| AI reports | Implemented with activation pending | The analyst uses a user-approved share of seven- and thirty-day workout totals to generate a private saved report. The request contract was tested with a stub provider response. Live calls need a configured OpenAI project, model, key, and spending limit. |
| Membership | Implemented with activation pending | The Free tier includes the dashboard, imports, training, goals, experiments, and read-only MCP. $19/month Pro adds AI reports. Hosted Checkout validates the configured price. Webhooks synchronize verified subscription state and save risk events for review. Checkout is disabled pending a pacelab Stripe sandbox, credentials, and lifecycle verification. |

Vercel reported successful pacelab app builds for `d2a2dbc` and `00fcb28` through the GitHub deployment checks. The 15 inherited tests passed on Node 24. A PostgreSQL 17-compatible local migration test using two fixture accounts and anonymous access exercised account isolation, provider secret access, missing import files, file retry idempotency, report ownership, token isolation, revocation, atomic wearable delivery, source separation, account-owned planning actions, worker-only report generation, and isolated, idempotent billing state. Live Supabase checks confirmed the applied constraints and privileges. The import function is no longer flagged as an exposed privileged function. The private token table intentionally has no direct RLS policies. Supabase still reports leaked-password checking as disabled.

The existing first three migration files use short sequence numbers, while live Supabase records them as `20261213172528`, `20261213180850`, and `20261213231133`. New migrations use their recorded live versions. Compare the old migration baseline before running a linked CLI push.

### Release gates

- Wearables need verified platform credentials and a provider onboarding flow that creates the private account mapping. No existing device account was implicitly linked.
- AI reports remain disabled until a pacelab OpenAI project, model, and budget are configured. Report generation requires an active Pro entitlement and explicit consent for each request.
- Connect a dedicated Stripe sandbox and run Checkout, Customer Portal, renewals, failed payments, cancellation, and risk delivery. Configure the risk-review workflow and confirm applicable tax settings before live payment activation. No live Stripe catalog or payments were created.
- OAuth onboarding for ChatGPT and clients without custom bearer credentials, live signed-in smoke tests, and self-serve account/file deletion and provider disconnection remain open production release gates.
