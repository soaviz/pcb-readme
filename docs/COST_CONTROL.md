# Cost control

Goal: the service can grow without an uncontrolled bill. Free local work costs nothing to run because it runs
on the user's machine. Only metered cloud jobs reach paid infrastructure, and each passes guards that live in
the database function that admits it (`enqueue_job`, migration 0003), so no client can skip them.

## Guards, in the order they run

| Guard | Setting | Behaviour |
| --- | --- | --- |
| Duplicate request | `(org, idempotency_key)` unique | same key returns the first job; nothing is charged twice |
| Kill switch | `feature_flags.compute_enabled` (off at seed) | no job admitted and no job claimed; billing and accounts keep working (test D07) |
| Organization state | `suspended_at`, `deleted_at` | refused |
| Job kind | `job_kinds.enabled` | AI, DRC, ERC and report kinds are off until their unit cost is measured |
| Budget | `budget_settings`, `cost_events` this month | 50 % info, 75 % warning, 90 % only essential kinds, 100 % no new metered job |
| Entitlement | plan's `requires_entitlement` | refused without the plan feature |
| Rate | `jobs_per_hour` per organization and per user | fixed one-hour windows (`take_rate_limit`) |
| Concurrency | `concurrent_jobs` per plan | refused while that many are live |
| Queue depth | `max_queue_depth` (200) | refused when the global queue is full |
| Same input running | unique `(org, cache_key)` while live | refused: the same analysis of the same bytes runs once |
| Credits | atomic reservation | refused when credits do not cover the estimate; never negative |
| Worker limits | `timeout_seconds` per kind (≤ 900), heap 256 MB, output 5 MB | killed, failed and released |
| Retries | `max_attempts` ≤ 5 (default 2) | then expired and released |
| Uploads | 50 MB per file, plan storage quota, no archives | refused before storage |
| Answers to agents | 200,000 characters | refused with a hint |

Automatic overage is off (`credit_accounts.auto_overage`, `flags.auto_overage`). When credits run out, paid
jobs pause; everything local keeps working.

## Cache keys

`cacheKey` (cloud `src/cost/model.js`) hashes: tenant or explicit sharing scope, input SHA-256, engine version,
schema version, canonical configuration, and the AI model when there is one. Two organizations never share a
result (test S04). Cached results expire (`analysis_cache.expires_at`) and are purged.

## Cost model

All money is integer micro-dollars (`cost_events.microusd`) or cents. Two bases are kept apart:
`observed` (provider invoices and meters) and `estimated` (this model). The budget guard adds both, so it errs
towards stopping.

| Unit | Placeholder price | Status |
| --- | --- | --- |
| vCPU-second | 20 µ$ | placeholder, to be replaced by the worker host's price |
| AI input / output token | 3 / 15 µ$ | placeholder; no AI provider configured; AI kinds disabled |
| Storage GB-month | 21,000 µ$ | placeholder |

**First measurement** (local machine, not cloud, 1 December 2026): comparing the bundled pico-ice revisions
(97 components, about 1,700 track pieces each, connectivity check on) took 0.28 s wall time, 0.56 s CPU and
265 MB resident memory in Node 25. At the placeholder price that is about 12 µ$ of CPU per comparison against
1 credit. Real figures need the worker container and its host price.

## Targets (operating goals, not guarantees)

| | Target |
| --- | --- |
| Base infrastructure | about $80 per month before usage growth (`budget_settings.monthly_budget_microusd = 80,000,000`) |
| Direct service cost | at most 25 % of paid revenue (`margin()` reports basis points; test S04) |
| Direct gross margin | at least 75 % |

## Before a job kind is enabled

1. Run it on the bundled boards and the largest test board in the worker container; record CPU seconds, memory
   and, for AI kinds, tokens.
2. Enter the host's and provider's prices; compute cost per job with `estimateJobCost`.
3. Set its credits so that cost stays under 25 % of the credit's revenue at the cheapest plan.
4. Set provider-side spending limits where the provider offers them (AI providers, object storage).
5. Turn on `job_kinds.enabled` and watch `budget_status()` for one billing period.
