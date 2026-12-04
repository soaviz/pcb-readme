# Security model

Covers the open core (this repository) and the cloud control plane (private package `pcb-readme-cloud`,
development mode). Each control names the test that exercises it.

## Assets and threats

| Asset | Threat | Control |
| --- | --- | --- |
| Private board files | read by another tenant; exposed by URL; used for training | RLS by organization; private bucket with short-lived signed URLs (design); consent records separate per purpose; no training use |
| Credits and subscriptions | client edits balance or plan; double charge on retry; negative balance | no client privilege on these tables; atomic SQL functions; idempotency keys; CHECK (balance >= 0); append-only ledger |
| Billing events | forged or replayed webhook; out-of-order delivery | HMAC signature with timestamp tolerance; unique (provider, event id); `last_event_at` ordering |
| Compute budget | runaway jobs; abuse; unbounded AI spend | guards inside `enqueue_job`; kill switch; budget thresholds; AI kinds disabled until benchmarked |
| Agents reading board data | prompt injection through names, values, labels, report text | MCP instructions and `ai-context.json` rules state that file text is data; tools are read-only and take no paths |
| Admin console | non-admin access; unaudited changes | platform admin check in the database function; every action written to `audit_logs` |

## Tenant isolation

- Organization is the tenant. `app.is_member(org)` and `app.has_role(org, roles)` are `security definer`
  helpers used by every policy, so membership checks do not recurse.
- Content tables: members read; owner, admin and engineer write; reviewers write review decisions.
  Nothing is hard-deleted by clients (soft delete through `deleted_at`).
- Migration 0005 revokes every table and function privilege from `anon` and `authenticated` and grants back
  the minimum. The test database applies Supabase's default "grant all" first, so the migrations are tested
  against the permissive default they will meet. Tests: `db.test.js` D01, D02, D03.
- `get_entitlements` and `storage_allowance` return nothing for a non-member. Test D01.

## Roles

owner > admin > engineer > reviewer > viewer. `set_member_role` checks server-side: admins cannot change an
owner, the last owner cannot leave or be demoted. Frontend role checks are convenience only. Test D02.

## Money paths

- Clients have no INSERT, UPDATE or DELETE on `subscriptions`, `credit_accounts`, `credit_ledger`,
  `usage_events`, `compute_jobs`, `webhook_events`, `audit_logs`, `api_keys`. Test D03.
- `credit_ledger` and `audit_logs` reject UPDATE and DELETE by trigger. Test D03.
- `reserve_credits` locks the organization's account row; twenty concurrent reservations against ten credits
  give exactly ten. Test D05 (PGlite runs one connection; the row lock is what serializes real concurrent
  connections and must be re-run against Supabase Postgres in staging).
- Webhooks: signature verified before the database is touched; the event id is recorded once in the same
  transaction that applies it; older events are recorded as ignored. Tests S01, S02, D08, V02, V03.

## Untrusted input

- Board, schematic and report files are parsed, never executed. Uploads are checked for type, size, NUL
  bytes, archive formats (refused) and real structure using the open-source parsers. Test S03.
- Workers run each job in a child process with a time limit (SIGKILL), a heap limit, a scrubbed environment and
  a fresh temporary directory that is removed afterwards. Test S06. **Not enforceable from Node and required of
  the production container:** no outbound network, read-only root filesystem, CPU quota, non-root user.
- `kicad-cli` is not used anywhere yet. DRC and ERC job kinds are disabled; no result is simulated.

## Secrets

`.env.example` lists every secret; the service-role key and webhook secrets are server-only. The public
repository holds no credential. The development server signs its session cookie (HttpOnly, SameSite=Strict)
with a per-process random secret and sends a restrictive Content-Security-Policy. Development sign-in accepts
any email and must never be deployed; production uses Supabase Auth.

## Agents

Local MCP: read-only, answers only from files named at start, no path arguments, answer size capped,
instructions say file text is data (`test/agent.test.js` A03, A04). `addInterpretation` refuses AI statements
without a model and cited evidence (A02). Hosted MCP is not built; it needs scoped API keys
(`api_keys.scopes`), per-key rate limits (`take_rate_limit`), project isolation and audit before it may run.

## Account deletion and retention

`delete_my_account` deletes organizations where the user is the only member (data marked for removal,
queued jobs canceled), leaves shared organizations, and refuses while the user is the last owner of a shared
organization (test D10). `purge_expired` marks temporary artefacts (24 h) deleted and clears expired cache and
rate windows (test D09). Physical erasure of storage objects is a scheduled job to add with Supabase Storage.

## Open items before production

Supabase project with the migrations applied and RLS re-tested over real concurrent connections; storage
bucket policies; worker container hardening; Supabase Auth providers; a penetration test of the API; a
reviewed consent text. See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md#production-readiness-checklist).
