# Implementation plan and state

Machine-readable twin: [`implementation-state.json`](../implementation-state.json). Updated 1 December 2026.
"Built" means implemented and covered by tests on a branch or in the private package; nothing below is released
or deployed unless it says so.

## Phases

| Phase | State | Where |
| --- | --- | --- |
| 0 Repository audit | done | baseline npm test 85/85, e2e 159/159, studio 137/137 on Chromium and WebKit; backup branch `backup/pre-saas-2026-12-01` |
| 1 Open core engineering | done | `feat/hardware-review`: multi-candidate compare, semantic diff, overlay, comparison schema, hashes and git revisions |
| 2 Cloud MVP | built in development mode | `pcb-readme-cloud`: auth model, migrations, RLS, workspaces, projects, revisions, storage registry, local/cloud wording, a development JSON API (consent, project, revision upload, comparison job, result). Not deployed; Supabase Auth providers and Storage not configured |
| 3 Revenue infrastructure | built in development mode | plans from config, entitlements, development checkout, subscription lifecycle by events, credit ledger, usage page, pricing page (in the cloud package). No provider, no live billing |
| 4 Cost-controlled compute | built in development mode | job queue, isolated worker, guards, budget thresholds, kill switch, cost model, first local measurement. Container hardening and host benchmarks not done |
| 5 Hardware review | done for deterministic parts | `feat/hardware-context`: wiring, intent, preflight, imported DRC/ERC. AI explanation and AI review **not built** (no provider; kinds disabled) |
| 6 Developer ecosystem | local parts done | `feat/agent-infrastructure`: context export, MCP context tools, CI command, Action check step; `feat/open-core-saas`: adapter registry and placement import. Hosted MCP and public SDK package not built |
| 7 Enterprise readiness | schema only | organizations, roles, API key table, audit logs exist; SSO, white-label and adapter contracts not built |
| 8 Release validation | partial | full test runs recorded below; security review written ([SECURITY_MODEL.md](SECURITY_MODEL.md)); no staging environment exists |

## Test results (1 December 2026)

| Suite | Result |
| --- | --- |
| `npm test` (core) | 121 / 121 |
| `test/e2e.py` Chromium / WebKit | 159 / 159, 159 / 159 |
| `test/e2e_studio.py` Chromium / WebKit | 137 / 137, 137 / 137 |
| `test/e2e_workspace.py` Chromium / WebKit | 46 / 46, 46 / 46 |
| `pcb-readme-cloud` `npm test` (Postgres 18 via PGlite) | 20 / 20 |
| GitHub CI on soaviz/pcb-readme#5–#8 | unit, browser (Chromium, WebKit) and Action checks pass |

No original assertion was removed or weakened. WebKit runs use Playwright 1.64.1 (WebKit build 2370); 1.65.2's
WebKit cannot click on this Mac.

## Local development

```bash
cd pcb-readme && npm test && npm start            # core and web app, http://localhost:8080
cd ../pcb-readme-cloud && npm install && npm test # cloud package
DEV_ADMIN_EMAIL=you@example.test npm run dev      # development cloud pages, http://localhost:8787
```

## Deployment instructions (for later, with the owner's approval)

1. Create the private repository from `~/pcb-readme-cloud` (`gh repo create … --private --source . --push`)
   and pin the core to a release tag.
2. Create one Supabase project in the region nearest the users; apply `supabase/migrations/0001…0005` in order
   with the Supabase CLI; run the seed from `config/` (`seedSql()`); re-run the RLS and concurrency tests against
   it with real concurrent connections.
3. Configure Supabase Auth (email; GitHub and Google OAuth apps owned by the owner) and a private Storage bucket
   `hardware-private` with signed URLs only.
4. Create a Vercel project for the hosted app with `SUPABASE_URL` and `SUPABASE_ANON_KEY` only; the service-role
   key goes to server functions and workers, never to the browser.
5. Keep `compute_enabled` off. Build the worker container (no network, read-only root, CPU and memory quota,
   non-root), measure each job kind, then enable kinds one by one.
6. Choose a billing provider after the checks in [BILLING_SPEC.md](BILLING_SPEC.md); add its adapter; test in its
   sandbox; only then set `BILLING_LIVE=true`.

## Production readiness checklist

- [ ] Owner approval for the private repository, Supabase project, Vercel project and their costs
- [ ] Migrations applied to a staging Supabase project; RLS and credit concurrency re-tested over real connections
- [ ] Supabase Auth providers configured; account deletion tested end to end including storage erasure
- [ ] Storage bucket private, signed URLs short-lived, erasure job scheduled
- [ ] Worker container hardened and benchmarked; job kinds' credits set from measured cost
- [ ] Provider-side spending limits set where available
- [ ] Billing provider chosen and verified for a Korean business; sandbox checkout, webhook, refund tested
- [ ] Terms, refund policy, privacy policy and consent text reviewed
- [ ] Pricing page published only with statuses that match what is on sale
- [ ] Penetration test of the API; dependency review of the cloud package
- [ ] Monitoring of `budget_status()`, queue depth and failed jobs; kill switch drill

## Blockers (cannot be done without the owner or an external party)

| Blocker | Needed | Effect until then |
| --- | --- | --- |
| Private GitHub repository | owner approval to create `soaviz/pcb-readme-cloud` | package stays local at `~/pcb-readme-cloud` with no remote |
| Supabase project, Vercel project | owner account and approval of cost | cloud mode runs only on the developer's machine |
| Payment provider | merchant eligibility for a Korean business, terms, owner decision | development provider only; Developer plan "waiting for billing approval" |
| AI provider and budget | provider choice, key, token budget | AI explanation and review job kinds disabled |
| KiCad in the worker | container with a validated kicad-cli version | cloud DRC/ERC kinds disabled; imported reports work |
| MODI Factory export format or API | confirmation from the vendor | adapter listed as unverified; generic CSV import only |
| Legal review | terms, refund and consent texts | no sale, no collection |
| Hosted MCP | production auth and API keys | local MCP only |

## Next executable task

Done in development mode: the JSON API for projects and revisions (consent, upload, list, comparison job,
result), with a second tenant refused at every step (`pcb-readme-cloud/test/api.test.js`). Next, needing a
Supabase project: replace the in-memory development store with a private Storage bucket and signed URLs, then
re-run the RLS and credit concurrency tests over real connections.
