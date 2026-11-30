# Hardware Passport: hosted service design (proposal)

Status: **design only. Nothing in this document is built.** pcb-readme today is a static page and a command-line tool with no login, no database and no data collection, and the open source tool will keep working that way.

This document sketches how a hosted service could be added later on Supabase (Postgres, Auth, Storage) and Vercel without changing those properties for people who do not sign in.

## Principles

1. **Local first.** Compiling a board never requires an account. The hosted service only stores what a signed-in user chooses to save.
2. **No automatic collection.** A board file or passport reaches the server only through an explicit save or submit action.
3. **Two consents, never merged.** Listing a project in the public gallery and offering its data for AI training are separate records with separate timestamps. One never implies the other.
4. **Row level security on every user-owned table.** The anonymous key can read only rows that are public by an explicit flag.
5. **Provenance is data.** Every stored passport keeps its source, licence statement and file hash.

## Data model

| Table | Purpose | Key columns |
| --- | --- | --- |
| `profiles` | One row per user | `id` (= `auth.users.id`), `handle`, `display_name`, `created_at` |
| `projects` | A hardware project | `id`, `owner_id`, `slug`, `title`, `created_at` |
| `project_versions` | One compiled revision | `id`, `project_id`, `label`, `board_sha256`, `created_at` |
| `hardware_passports` | The passport JSON | `id`, `version_id`, `passport` (jsonb), `passport_version`, `tool_version` |
| `source_provenance` | Where the board came from | `id`, `version_id`, `kind`, `repository`, `ref`, `file_url`, `license_name`, `license_url`, `stated_by` |
| `project_visibility` | Who can see a project | `project_id`, `visibility` (`private`, `unlisted`, `public`), `updated_at` |
| `consent_records` | Append-only consent log | `id`, `project_id`, `user_id`, `kind` (`public_listing`, `ai_training`), `granted` (bool), `text_version`, `created_at` |
| `gallery_submissions` | Request to appear in the gallery | `id`, `project_id`, `status` (`pending`, `approved`, `rejected`, `withdrawn`), `reviewed_by`, `created_at` |
| `feedback` | Messages from users | `id`, `user_id` (nullable), `kind`, `body`, `created_at` |
| `analytics_events` | Privacy-minimal counters | `id`, `name`, `day`, `props` (jsonb, allow-listed keys only) |
| `integrations` | Connected accounts | `id`, `owner_id`, `provider`, `external_id`, `created_at`. Tokens live in Supabase Vault, not in this table |

Board files themselves are optional. If stored, they go to a private Storage bucket keyed by `owner_id/project_id/version_id`, with the same ownership policy.

## Row level security

RLS is enabled on every table. Sketch of the policies:

```sql
alter table projects enable row level security;

create policy "owner reads own projects" on projects
  for select using (owner_id = auth.uid());

create policy "anyone reads public projects" on projects
  for select using (exists (
    select 1 from project_visibility v
    where v.project_id = projects.id and v.visibility = 'public'));

create policy "owner writes own projects" on projects
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
```

- `project_versions`, `hardware_passports`, `source_provenance` and `project_visibility` inherit access through their project: readable by the owner, and by anyone when the project is public. Writable by the owner only.
- `consent_records`: the owner can insert and read. Nobody can update or delete, so the history of consent cannot be rewritten. Withdrawal is a new row with `granted = false`.
- `gallery_submissions`: the owner can insert, read and withdraw. Status changes are made by a reviewer role through a server function.
- `feedback`: anyone can insert. Only the reviewer role can read.
- `analytics_events`: insert only, through a server function that drops any key not on the allow list. No client can read it.
- `integrations`: owner only.

## Consent rules

- A project appears in the gallery only when its latest `public_listing` consent is granted, its visibility is `public`, and its submission is approved.
- A passport is eligible for any training export only when the latest `ai_training` consent for that project is granted. Public visibility alone is never enough.
- Each consent row stores the version of the text the user agreed to.
- Withdrawing consent removes the project from future exports. What happens to data already exported must be stated in the consent text before any export exists.

## Analytics

Planned, not collecting. The live site today sends no analytics at all.

| Event | Properties allowed |
| --- | --- |
| `landing_visit` | language, referrer host |
| `demo_board_open` | gallery id (one of the six public ids) |
| `import_success`, `import_error` | source kind (`local`, `github`, `bundled`), error class |
| `passport_export` | file type |
| `github_outbound_click` | none |
| `feedback_submitted` | kind |

Never recorded: file names, repository URLs of user boards, net names, component values, bills of materials or any file content. No cookies and no cross-site identifiers. Stars, forks and contributors are read from GitHub's public API, not collected from visitors.

## Deployment shape

- GitHub Pages keeps serving the open source build.
- A separate Vercel project serves the hosted app. It shares no environment variables with other projects.
- A separate Supabase project holds the data. Service-role keys stay on the server side only.

## Open questions

- Whether storing board files is needed at all, or passports are enough
- A reviewed consent text for AI training, and an audit process, before any collection is built
- Pricing, which is undecided
