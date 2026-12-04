# Proposal for review: consent to AI training, and how it could be audited

Status: **a proposal, published for comment. Nothing in it is built.** pcb-readme collects no data today,
and no collection will be built before this document has been reviewed in public. Comments are welcome in
the issue tracker.

## Why write this before building anything

Board files are people's work. A tool that reads them is one decision away from keeping them. This
document fixes the rules first, in the open, so that any later feature can be checked against them.

## What exists today

- The web page and the command line tool read a board file on the user's device. Nothing is sent.
- Two tick boxes write a declaration into the exported files: "may be listed in a public gallery" and
  "may be used to train AI models". They are independent, off by default, and are text in a file the user
  keeps. Nobody receives them.
- The community gallery is a list of links added by owners through pull requests. A listing never includes
  AI training consent.

## Principles

1. **Two consents, never one.** Showing a board publicly and using it to train models are different
   things. Neither implies the other, in the interface, in the data, or in any terms.
2. **Opt in, per board, by the owner.** No default, no bundle with another feature, no account-wide
   switch that covers future boards.
3. **The owner can see and withdraw.** A person can list what they consented to and withdraw each item.
   Withdrawal stops future use and is recorded.
4. **Purpose is named.** Consent is for a stated use, by a stated party. A new use or a new party is a new
   question.
5. **The licence still applies.** Consent does not replace or weaken the licence of the design. If the two
   disagree, the stricter one wins.
6. **Provable after the fact.** For any board in any dataset it must be possible to show who consented,
   when, to what wording, and for which exact file.
7. **No consent, no storage.** A file without a valid consent record is not kept, not even "for later".

## What a consent record would hold

| Field | Meaning |
| --- | --- |
| `subject` | SHA-256 of the exact board file, and its passport |
| `granted_by` | An identity the owner controls, for example a verified repository owner |
| `ownership_evidence` | How ownership was checked: push access to the repository, or a signed statement |
| `scope` | `public_listing` or `ai_training`. One record per scope |
| `purpose` | The wording shown to the person, stored in full, with its version |
| `recipient` | Who may use the data |
| `licence_at_grant` | The licence of the design as stated at that time |
| `granted_at`, `withdrawn_at` | Times in UTC |
| `signature` | A signature over the record by the collecting service |

## How it could be audited

- **Append-only log.** Every grant and withdrawal is an entry in a log whose entries are chained by hash.
  The current head of the log is published regularly, so that a later rewrite would be visible.
- **Dataset manifests.** Any dataset built for training lists the hash of each file and the id of the
  consent record that covers it. A manifest with a file that has no valid record fails the build.
- **Withdrawal propagates.** A withdrawn record removes the file from the next manifest. Models already
  trained cannot forget a file. The proposal is honest about that: the commitment is no further use, plus
  a public list of which dataset versions contained the file.
- **Independent check.** The log and the manifests are enough for a third party to verify coverage
  without access to the board files themselves.

## What this proposal does not solve

- Proving that the person who consents really owns the design. Repository access is evidence, not proof.
- Designs that contain third-party work under a licence that forbids this use.
- Removing a design's influence from a model that has already been trained.
- Law that differs by country. This document is not legal advice, and a real system needs legal review.

## What would have to be true before anything is built

- This proposal has been open for comment, and the comments have been answered in public.
- The wording shown to owners has been tested with owners.
- There is a party that will run the log and can be held to it.
- The cost of running it is known and accepted.

Until then the answer to "is my board used for AI training" stays what it is today: no, because nothing is
collected.
