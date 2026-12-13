# pacelab feature audit and execution record

Reviewed 2026-12-13 against pacelab_feature_audit_and_roadmap.md, the repository, and Supabase. This audit distinguishes working persisted features from example UI and integration stubs. Competitor claims and prices in the supplied roadmap remain unverified background. The lowercase pacelab brand is retained.

## Execution in this update

The /training workspace adds a saved calendar, structured workout builder, drag-to-reschedule with version conflict checks, duration-based compliance, file import, canonical source selection, 42/7-day load curves, 28-day planned-load projection, and daily wellness check-ins. Original files are private. Import transactions group overlapping activities and ignore repeated file hashes. Conservative derived-sample filters retain raw data.

The existing /dashboard is still the explicitly labelled example workspace with saved layout and athlete settings. Its calendar button now opens the persisted training calendar. The fitness, import, and check-in sidebar entries open real account data.

## Audit of every roadmap item

| Feature | Priority | Status after update | Gap, blocker, or implementation evidence |
| --- | --- | --- | --- |
| Classic PMC: CTL/ATL/TSB | MVP | Available | 42/7-day recursive EWMA and prior-day balance in training/model.ts. Uses pacelab session-RPE AU, not TrainingPeaks TSS. Zero initialization and missing-history coverage are disclosed. |
| Predictive future load | MVP | Partial | 28-day projection uses unmatched plans with duration and planned RPE. HR/power/pace targets are not automatically converted into RPE. Missing intensity is reported as unprojected. |
| Auto eFTP / critical pace | MVP | Missing | Needs validated effort selection, sufficient clean power/pace samples, and explicit uncertainty. One maximal effort alone cannot independently identify both critical power and anaerobic reserve. No fabricated automatic threshold is written. |
| CP/CS and W′/D′ balance | V2 | Missing | Fit multi-duration maximal efforts, model recovery, and validate sport-specific assumptions before implementation. |
| Durability | V2 | Missing | Requires sufficient continuous power data, accumulated work calculation, and comparable pre/post-fatigue efforts. |
| Training model classification | V2 | Missing | Requires reliable time in configured zones and validated distribution classification. Do not derive muscular load from HR alone. |
| Submaximal fatigue testing | V3 | Missing | Requires repeated standardized efforts, longitudinal matching, and confounder controls. |
| HRV-derived metabolic intensity | V3 | Missing | Requires RR intervals, licensed/validated method, artifact rejection, and validation. Daily RMSSD is insufficient. |
| VLamax and multi-model curves | V3 | Missing | Requires validated multi-effort models, selection criteria, uncertainty, and reference testing. |
| Auto spike / artifact filtering | MVP | Partial | Derived HR bounds, isolated power spike handling, invalid GPS and extreme-jump checks, and cadence-lock review flags. Retains raw files/samples. Broad signal classification and device-specific tuning remain. |
| ML interval and climb detection | V2 | Missing | Requires clean streams, segmentation labels, elevation correction, and evaluation dataset. |
| Cardiac drift and efficiency | V2 | Missing | Requires steady-block detection, time weighting, pause/gap handling, and comparable environmental context. |
| Smart segments | V2 | Missing | Requires spatial matching, privacy rules, route store, and recurring-effort comparison. |
| Drag-and-drop training calendar | MVP | Available | Persisted week/month views, rescheduling with version guards, matched completions, and volume totals. Date editing also supports keyboard/touch use. |
| Structured workout builder | MVP | Available | Warm-up/work/recovery/cooldown, HR/power/pace/RPE targets, step repeats, and expanded work/recovery pairs. Server validates targets and total duration. |
| Two-way watch sync | MVP | Missing | Garmin/COROS/Apple authorization, credentials/SDK, provider delivery format, consent, and end-to-end delivery verification are still required. Pending status is explicit. |
| Reusable plans and 3:1 guardrails | V2 | Missing | Needs plan/template containers, apply/undo semantics, and user-configurable recovery heuristics. |
| Strength builder | V2 | Missing | Existing demo exercise rows are not a saved strength builder. Needs exercise/set entities and history. |
| AI adaptive rescheduling | V3 | Missing | Requires validated readiness signals, reversible proposals, user constraints, and approval controls. |
| Race-day pacing planner | V3 | Missing | Requires course elevation, weather, validated athlete models, and uncertainty. |
| Planned-vs-completed compliance | MVP | Available | Green/amber/red calendar borders use symmetric duration variance of ≤10%, ≤25%, or >25%. Unmeasured comparisons remain unknown. Removed dashboard compliance KPI stays removed. |
| Daily wellness check-in | MVP | Partial | Saved resting HR, RMSSD, sleep duration/quality, soreness, fatigue, notes. Prior 21-day median baseline needs ≥7 reported nights. Automatic overnight HRV ingestion is pending. |
| PAIR injury reports | V2 | Missing | Needs location/severity/duration records, consented coach access, and clinically appropriate language. |
| Weather/environment tagging | V2 | Missing | Needs provider selection, historical timestamps/location access, and attribution. |
| Wellness-performance correlations | V3 | Missing | Needs longitudinal paired observations, missingness/confounding controls, and descriptive-only presentation. |
| Coach roster and alerts | MVP | Missing | Requires explicit invitations/consent, scoped coach membership RLS, roster UI, and alert preferences. No coach has implicit access. |
| Workout comments and inbox | MVP | Missing | Requires thread/message records, authorized recipients, unread state, and retention/deletion behavior. |
| Multi-sport threshold profiles | V2 | Partial | Saved general/run/cycle/swim HR, run/cycle power and editable zone counts. Distinct road/TT/trail/swim pace profiles are pending. |
| Coach economics | MVP/V2 | Missing | Product proposal only. Requires roster limits, entitlements, billing decisions, and approved pricing. |
| Plan marketplace and clubs | V3 | Missing | Requires templates, payments, payouts, refunds, tax handling, and team authorization. |
| Universal file ingestion | MVP | Partial | FIT/GPX/TCX single-session uploads up to 4 MB, retained originals, deduplication, sample quality flags, RPE scoring, and plan reconciliation. OAuth feeds, larger direct-to-storage uploads, multi-session files, and broad real-device validation remain. |
| Zero-config default dashboards | MVP | Partial | Existing example dashboard is polished but remains sample data. The new training workspace reads real data; responsive navigation and defaults are available. Readiness modeling is pending. |
| Expanded wearable sync | V2 | Missing | Requires approved partner access and verified normalizers for each additional provider. |
| AI post-workout debriefs | V2 | Missing | Requires stable summaries and 30-day context, model configuration, costs, and factual output checks. |
| Custom formula builder | V3 | Missing | Needs bounded expression language, sandbox/resource limits, metric definitions and sharing model. |
| Public REST / MCP | V3 | Missing | Current authenticated internal routes are not a public API. Needs scopes, token lifecycle, rate limits, schemas, and MCP transport. |

## Calculation and data conventions

- Recorded load uses one chosen raw activity per workout group. RPE × duration is preferred. The existing optional HR-reserve estimator is labelled estimated. Missing intensity stays unscored.
- CTL[d] = CTL[d−1] + (load[d] − CTL[d−1])/42. ATL uses /7. Form[d] = CTL[d−1] − ATL[d−1].
- Future unmatched plans contribute duration × planned RPE. Past plans never replace actual observations. Forecasts can change when plans or thresholds change.
- Check-in RMSSD baseline uses the previous 21 calendar days, excluding today. A minimum of 7 reported nights is required.
- RPE and all HR/power/pace targets are user supplied. No automatic threshold, diagnosis, readiness score, or injury forecast is invented.
- File hashes make retries idempotent. Canonical overlap matching requires the same sport, starts within 5 minutes, and ≥80% overlap of the shorter duration. Ambiguous overlaps are marked unresolved and can use explicit source selection.
- FIT uses Garmin's official @garmin/fitsdk decoder and integrity check. XML input rejects DTD/entities and validates structure. A successful file parse is not proof of sensor accuracy.

## Next implementation sequence

1. Validate imports across actual Garmin/COROS/Apple exports, multi-device overlap cases, malformed inputs and larger files. Measure end-to-end p50/p95 latency before claiming the sub-three-second gate.
2. Finish real-data dashboard binding, sample detail views, plan/source editing and robust import histories. Add validated candidate threshold estimation only after sufficient reference data exists.
3. Implement invitation-based coach memberships and RLS, roster views, session comment threads and inbox before free-coach entitlements.
4. Complete vendor applications and consented OAuth/token storage, ingestion normalizers, reconciliation, and watch delivery. Verify repeat/target semantics on each actual device.
5. Run a beta cohort and measure weekly retention. The ≥80% gate is a cohort outcome, not a code feature.
6. Begin V2 physiology and commerce after reliable MVP data coverage and the watch-delivery gate. V3 remains deferred as the supplied roadmap directs.

## Phase gates

MVP is not declared complete. Watch delivery, candidate threshold estimation, coach/inbox workflows, cohort retention and latency validation remain open. V2/V3 physiological and revenue gates are also open.

Sources used to implement this pass:
- https://www.trainingpeaks.com/learn/articles/what-is-the-performance-management-chart/
- https://github.com/garmin/fit-javascript-sdk
- https://github.com/NaturalIntelligence/fast-xml-parser

## Release verification — December 13, 2026

- Vercel production build passed at commit `7ac3a02af6ac5882749cf6c773036b3020986209`; production alias points to this release.
- All 15 pure calculation/validation tests passed.
- Live signed-in test saved a 20-minute plan with planned RPE 5 and a clearly labeled synthetic wellness check-in.
- Live GPX upload decoded 121 samples, retained the original privately, created one canonical workout, matched the plan and displayed on-target duration compliance. Server processing reported 505 ms for this small fixture. This is not an end-to-end latency percentile result.
- Uploading the identical file again returned “already imported”; database verification confirmed one group and one source.
- Fitness view reported 100 AU, CTL 2.4 AU/day, ATL 14.3 AU/day and prior-day form 0.0 for the first recorded session.
- RLS is enabled on plans, check-ins and sample storage tables. Cross-account adversarial integration tests remain outstanding.
- Real-device FIT/TCX exports, drag interaction across browsers, vendor delivery and representative high-volume files still require validation. The synthetic entries remain labeled in the testing account.
