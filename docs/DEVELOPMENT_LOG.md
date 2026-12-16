# pacelab development log

## December 15, 2026

Started from main at `7fb1ca0`. The existing repository already contained a real-data overview, workout file imports, a saved training calendar, wellness check-ins, and deterministic training calculations. The legacy HTML dashboard was still the sign-in destination. Garmin, Google Health, and Terra endpoints had not completed end-to-end sync.

| Area | Status | Evidence |
| --- | --- | --- |
| Performance workspace | Implemented | Sign-in and the old dashboard URL open the protected overview. It uses recorded canonical workouts, reports distance coverage, and links to training, recovery, import, and MCP connections. Theme selection supports system, light, and dark. |
| Health data boundaries | Applied and verified | Supabase validated three same-owner foreign keys. Direct authenticated reads of provider secrets and anonymous token management are denied. File import now verifies a private source object before the existing commit and deduplication transaction. No application rows were deleted or backfilled. |
| Read-only MCP | Implemented and database-tested | Streamable HTTP JSON-RPC at `/api/mcp` lists one tool, `get_training_summary`. The tool shares only 7- or 30-day workout aggregates. The account settings create one-time-displayed, revocable bearer tokens. Token verification is scoped to the account in PostgreSQL. OAuth discovery and ChatGPT connector onboarding are pending. |
| Wearables | Pending | Existing FIT, GPX, and TCX import persists. Direct vendor sync still requires authenticated connection onboarding, production payload checks, and vendor access. |
| AI, goals, experiments, billing | Pending | The database exposes a signed-in aggregate snapshot for the analyst. Existing plans and fitness reporting remain available. The analyst, additional workflows, and $19/month checkout still need implementation or activation. |

The 15 inherited tests passed on Node 24. A PostgreSQL 17-compatible local migration test using two fixture accounts and anonymous access exercised account isolation, provider secret access, missing import files, file retry idempotency, report ownership, token isolation, and revocation. Live Supabase checks confirmed the applied constraints and privileges. The import function is no longer flagged as an exposed privileged function. The private token table intentionally has no direct RLS policies. Supabase still reports leaked-password checking as disabled.

The existing first three migration files use short sequence numbers, while live Supabase records them as `20261213172528`, `20261213180850`, and `20261213231133`. New migrations use their recorded live versions. Compare the old migration baseline before running a linked CLI push.
