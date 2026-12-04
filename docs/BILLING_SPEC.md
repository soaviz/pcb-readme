# Billing specification

Status: **interface and development provider built and tested; no payment provider chosen; no live billing.**
Prices and limits live in `pcb-readme-cloud/config/plans.json` and are hypotheses.

## Plans

| Plan | Proposed price | Status in config | Notes |
| --- | --- | --- | --- |
| Community | $0 | available | Every local feature, forever. No account needed |
| Developer | $12 / month | pending billing approval | 10 private projects, 2 GB, 100 credits a month, history, private sharing, cloud reports |
| Team | $49 / month | private beta, behind `plan_team` flag | 3 members, 50 projects, 20 GB, 500 credits, RBAC, review workflows, GitHub sync, audit history |
| Enterprise | custom | contact, behind `plan_enterprise` flag | organizations, SSO, API, dedicated deployment, adapters, support |

Nothing local moves behind a plan. Prices are never written into page code: pages render `plans.json`.

## Adapter interface

`createCheckout`, `createCustomerPortal`, `verifyWebhook`, `getSubscription`, `cancelSubscription`,
`reconcileSubscription`, `purchaseCredits`, `getEntitlements` (`src/billing/adapter.js`, `assertAdapter`).
A provider is an object with these methods plus `name` and `live`. The development provider (`live: false`)
signs its own events with a local secret and contacts nobody.

## Rules

1. A subscription changes only through a verified provider event or a server-side reconciliation against the
   provider's API. A browser redirect after checkout changes nothing (tests S02, V02).
2. Webhooks: signature with a five-minute timestamp window; refused before the database when invalid; the event
   id is stored once (`unique (provider, event_id)`) in the transaction that applies it; events older than the
   subscription's `last_event_at` are recorded as `ignored_out_of_order`; unknown types are recorded and
   ignored; every applied event is audited. A failure returns HTTP 500 so the provider retries (test D08).
3. Included credits are granted once per subscription and period (`period:<provider>:<subscription>:<start>`).
4. Integers only: cents for money, whole credits.

## Credits

| Operation | Proposed credits | Enabled |
| --- | ---: | --- |
| Any local operation | 0 | always |
| Cloud comparison | 1 | yes, in development |
| Board analysis | 1 | yes, in development |
| AI explanation | 3 | no: no provider, not benchmarked |
| AI design review | 5 | no |
| Cloud DRC or ERC | from 5 | no: needs kicad-cli in the worker |
| Detailed report | from 10 | no |

- Buckets: **monthly** (from the plan, expire at period end, no rollover) and **purchased** (do not expire
  by this system; any expiry must be written in the terms before sale). Monthly credits are spent first.
- Lifecycle: estimate → entitlement → limits → **reserve** (atomic, never negative) → run → **settle** the
  actual amount (never more than reserved) → unused part returns, purchased first.
- **Refund policy**: a job that fails, times out after its last attempt, or is canceled before it runs is
  charged 0 credits; the whole reservation returns. A job that succeeds is charged what it used, up to the
  estimate shown before it ran. Retries of the same request reuse the same reservation (idempotency key).
- `reconcile_credits` recomputes balances from the ledger and compares them with the cached balances.

## Provider evaluation (nothing assumed)

A provider is selected only after the owner confirms each point from the provider's current official terms:

| Criterion | To confirm |
| --- | --- |
| South Korean business eligibility | Can a business registered in Korea open an account, and with which documents |
| International subscriptions in USD | Supported currencies and payout to a Korean bank account |
| Tax and VAT | Whether the provider is merchant of record and handles VAT, GST and US sales tax |
| Webhooks | Signature scheme, retry policy, ordering guarantees, event ids |
| Refunds and disputes | API and fees |
| Onboarding | Review time, prohibited categories |
| Fees | Per-transaction and payout fees, entered into `cost_events` as `payment_fees` |

Candidates named in the brief (Stripe, Paddle, Lemon Squeezy) have **not** been checked against these points.
Writing an adapter for one is a small task once it is chosen; its tests reuse S01, S02 and D08.

## Before live billing

Owner approval; provider account and terms; webhook secret in the server environment; `BILLING_LIVE=true`
and the `live_billing` flag; sandbox checkout tested end to end with the provider's test cards; a refund
tested; legal pages (terms, refund policy, privacy) reviewed.
