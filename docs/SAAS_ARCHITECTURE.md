# pcb-readme: open core and cloud architecture

Status, 1 December 2026. **The open core is built and tested. The cloud control plane is built and tested in
development mode only, in a separate private package that is not published and not deployed.** No account,
payment, storage bucket or AI call exists in production. The live site keeps working exactly as before:
no login, no upload, no analytics.

Positioning: make hardware readable by humans and AI. pcb-readme owns hardware context, review, provenance,
collaboration and agent access. It does not place or route boards, and it complements KiCad, MODI Factory,
Altium, EasyEDA and other design tools through files they document.

## Five parts

```
           ┌──────────────────────── public, MIT: github.com/soaviz/pcb-readme ────────────────────────┐
  board ──▶│ 1 Local engine   parser · passport · compare · wiring · intent · preflight · context · MCP │──▶ files on the user's disk
  files    │                  browser page and CLI, no network, no account                             │
           └───────────────────────────────────────────┬────────────────────────────────────────────────┘
                                                       │ versioned dependency (pinned tag)
           ┌──────────────── private: pcb-readme-cloud (local repository today, no remote) ─────────────┐
           │ 2 Control plane  Supabase Auth + Postgres (RLS) · organizations · projects · revisions      │
           │ 3 Compute        Postgres job queue · isolated workers running the local engine            │
           │ 4 Billing        plans · entitlements · credit ledger · billing adapter · webhooks         │
           │ 5 Integration    EDA adapters (registry in the core) · GitHub Action · hosted MCP (later)  │
           └────────────────────────────────────────────────────────────────────────────────────────────┘
```

| Part | Where | State |
| --- | --- | --- |
| Local engine | `src/` of this repository | Released parts on the live site; v0.3–0.5 on branches |
| Control plane | `pcb-readme-cloud/supabase/migrations`, `src/api` | Built in development mode, 20 tests on Postgres 18 (PGlite), including a JSON API for projects and revisions. Not deployed |
| Compute workers | `pcb-readme-cloud/src/jobs` | Built: claim, isolated child process with time and heap limits, settle. Container hardening is a deployment task |
| Billing and entitlements | `pcb-readme-cloud/src/billing`, migrations 0002 and 0004 | Built with a development provider that moves no money. No real provider chosen |
| Integration | `src/adapters/` (core), `action.yml`, `src/mcp.js` | Registry and generic placement import built; hosted MCP not built |

## Why two repositories

The core stays MIT and complete on its own: every free feature keeps working with no account and no network.
Billing internals, server code and operational configuration live in `pcb-readme-cloud`, which depends on a
pinned version of the core. A private GitHub repository is created only with the owner's approval, so the
package lives at `~/pcb-readme-cloud` as a git repository with no remote; its README has the one command that
publishes it privately.

## Local mode and cloud mode

| | Local mode (today) | Cloud mode (development only) |
| --- | --- | --- |
| Where files are parsed | the browser or the CLI on the user's machine | the browser first; a worker only for a paid job the user starts |
| Account | none | Supabase Auth: email, GitHub, Google when configured |
| Upload | never | only after an explicit `cloud_storage` consent record, per organization |
| Wording on screen | "Your files stay on your device." (Workspace → Connect) | "Save, collaborate, and automate in your private workspace." |
| Cost to the user | 0, always | credits for metered jobs; local work costs 0 credits |

## Data model (migrations 0001–0006)

Tenant: the **organization**. Every user gets a personal organization on first sign-in.

| Group | Tables |
| --- | --- |
| Identity and tenancy | `profiles`, `organizations`, `organization_members` (owner, admin, engineer, reviewer, viewer), `organization_invitations` |
| Hardware | `workspaces`, `projects`, `board_revisions` (SHA-256, format, git ref), `hardware_artifacts` (kind, schema and engine version), `design_intents`, `design_candidates`, `review_reports`, `storage_objects` |
| Consent | `cloud_consents` (append-only by policy: insert and read only) |
| Billing | `plans`, `plan_entitlements`, `subscriptions`, `credit_accounts`, `credit_ledger` (append-only), `usage_events`, `webhook_events`, `api_keys` |
| Compute and cost | `compute_jobs`, `job_kinds`, `analysis_cache`, `rate_limit_windows`, `cost_events`, `budget_settings` |
| Operations | `feature_flags`, `platform_admins`, `audit_logs` (append-only) |

Every tenant table has row level security; 0005 then revokes all privileges and grants back only what the
policies were written for, so Supabase's default grants cannot open a table. Money and credits are integers.
Clients cannot write subscriptions, credits, jobs, audit or webhook state: only security-definer functions
called by the server can. Details: [SECURITY_MODEL.md](SECURITY_MODEL.md).

## Request paths

- **Metered job**: estimate (credits per kind, shown before running) → `enqueue_job` checks kill switch,
  organization status, job kind enabled, budget level, entitlement, per-organization and per-user rate,
  concurrency, queue depth, duplicate key, then reserves credits atomically → worker `claim_job` (SKIP
  LOCKED) → isolated run → `finish_job` settles actual credits or releases all on failure →
  `expire_stale_jobs` retries or releases timed-out jobs. [COST_CONTROL.md](COST_CONTROL.md).
- **Subscription**: checkout URL from the adapter → provider → signed webhook → `handleWebhook` verifies the
  signature → `apply_billing_event` records the event once, ignores older events, applies, grants the period's
  credits once, audits. A browser redirect changes nothing. [BILLING_SPEC.md](BILLING_SPEC.md).
- **Upload**: type, size and real structure checked with the open-source parser → consent and quota checked
  in `register_upload` → private bucket, short-lived signed URLs (Supabase Storage; not wired yet).

## Infrastructure (proposed, nothing created)

Vercel for the hosted app, one Supabase project (Postgres, Auth, Storage), container workers when the first
metered kind is enabled, Cloudflare R2 only if storage grows past Supabase's tier. No Kubernetes, no Redis, one
database. Target base budget about $80 per month before usage growth; the budget is a setting
(`budget_settings`) and the guards act on it. Nothing is provisioned without the owner's approval.

## Consent rules (from the earlier proposal, still binding)

- Cloud storage, AI processing, public sharing and AI training are four separate consents with separate
  records and the version of the text agreed to. One never implies another. Withdrawal is a new record.
- Uploaded files are not used for AI training. A training export, if one is ever built, requires the latest
  `ai_training` consent of that organization to be granted; public visibility alone is never enough.
- What happens to data already exported must be stated in the consent text before any export exists.

## Analytics (from the earlier proposal, still binding)

Planned, not collecting. The live site sends no analytics. If added: allow-listed counters only (landing
visit, demo board opened, import success or error class, export file type), never file names, user board URLs,
net names, values, BOMs or file content, no cookies and no cross-site identifiers.

## Documents

[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · [SECURITY_MODEL.md](SECURITY_MODEL.md) ·
[COST_CONTROL.md](COST_CONTROL.md) · [BILLING_SPEC.md](BILLING_SPEC.md) · [EDA_INTEGRATION.md](EDA_INTEGRATION.md) ·
[`implementation-state.json`](../implementation-state.json)
