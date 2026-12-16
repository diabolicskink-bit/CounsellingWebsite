# Database

## Migration procedure

[Release permissions](../AGENTS.md#git-and-release-workflow) cover the compatible
migrations required for an authorized Preview or promotion. Check status and
review the pending SQL before deploying dependent code. The apply command runs
**all pending migrations** in filename order. If any are destructive,
incompatible or unrelated, get separate direction before applying the batch.

Confirm the Vercel project and pull only the intended environment. Stop if
the pull fails. Both commands read `DATABASE_URL` directly from the matching
ignored file and ignore the shell's value. The target label identifies the
file selected. It cannot detect credentials copied into the wrong file.
Keep connection strings and other secrets out of output and version control.

Status reads the migration ledger in a read-only transaction. It lists pending
files, including all files if the ledger is absent, without creating a table.
Both commands reject unknown applied migrations or changed checksums.
Investigate unexpected results before proceeding.

### Preview

Working branches and staging share one Preview database. Keep schema changes
compatible with other active Previews. Use this environment for development
and [Preview verification](../docs/guidance/VERIFICATION.md#vercel-preview).

```powershell
npx.cmd vercel env pull .env.preview.local --environment=preview --yes
if ($LASTEXITCODE -ne 0) { throw "Preview environment pull failed." }
npm.cmd run db:status:preview
```

Apply the reviewed batch with `npm.cmd run db:migrate:preview` when required.

### Production

For a Production promotion or explicitly authorized Production migration,
check the target separately before the dependent deployment.

```powershell
npx.cmd vercel env pull .env.production.local --environment=production --yes
if ($LASTEXITCODE -ne 0) { throw "Production environment pull failed." }
npm.cmd run db:status:production
```

Apply the reviewed batch with `npm.cmd run db:migrate:production` when required.
Do not pull Production into `.env.local` or `.env.preview.local`. Remove the
generated `.env.production.local` file when local Production access is no
longer required.

## Migration history and storage

The migration command records each filename and checksum in
`visit_schema_migrations`, skips migrations already applied unchanged, and
refuses to continue if an applied migration file has been edited. Checksums use
canonical LF line endings while accepting equivalent legacy LF or CRLF hashes,
so applying from Windows and verifying from Linux does not create false drift.

The application connects to Neon through the server-only `DATABASE_URL`
environment variable. Never prefix this variable with `VITE_` or expose it to
browser code.

Production and Preview use separate Vercel-managed Neon resources. Development
receives neither database. Versioned SQL lives in `database/migrations/`.
Migration `0003` adds nullable BotID verdict and verified-bot identity
fields, `0004` adds visit-linked analytics events, `0005` adds the persistent
visitor exclusion list used by private reports, and `0006` adds bounded
cumulative visible-time seconds to each page view. Migration `0007` adds the
initial bounded user-agent, server-derived device type, and browser-reported
WebDriver flag to each visit. The protected reporting reader joins those fields
to the retained visit ledger, while the saved query templates expose exact
visit diagnostics or grouped device and WebDriver counts as appropriate.
Migration `0012` updates bot-column descriptions for the combined BotID,
User-Agent and IP/DNS identification; it adds no columns and changes no visit
records. This comment-only migration is not a runtime prerequisite.

Migration `0013` creates `analytics_excluded_enquiries`, keyed to an individual
`site_visit_events.id` with cascading deletion. It stores the owner's reporting
exclusion without changing collected events or visits. Apply it before deploying
the enquiry-exclusion reporting code. Preview received `0012` and `0013` on
21 October 2026. Check current status separately for each environment.

Migration `0014` adds `section_visible` to the event constraints. Each record
requires a client source, a page view and one allowlisted section identifier.
Apply it in each environment before deploying section tracking there. Older
visits have no section observations to backfill.

`visit_ledger` is the read-only reporting view created by migration `0002` and
extended by migration `0003`. It marks the earliest retained visit for an
anonymous browser ID as `new`, marks later retained visits as `returning`,
classifies traffic, adds page-view totals, and exposes the nullable bot
classification and best-effort name/category. The private analytics interfaces read it
through the Basic Authentication-protected `GET /api/analytics` function and
join the visit-level request diagnostics from `site_visits`. The separately
protected `GET|PUT /api/analytics/exclusions` function lists and updates visitor
exclusions; it does not delete visit history.
The protected `GET|PUT /api/analytics/enquiry-exclusions` function lists, excludes
or restores individual successful-form, phone-link or email-link events. The
list includes every retained enquiry exclusion, whether or not the visitor is
also excluded. Excluded events no longer count toward enquiry metrics but remain
visible in report journeys and the monthly Show excluded view.

The reporting queries additionally derive `repeat_paid` for repeated GCLIDs with
matching ad details across all retained history. This does not change the view
or stored visits and requires no migration. See
[reporting semantics](../docs/reference/SYSTEM.md#reporting-semantics) for the
matching rule, filters and enquiry attribution.

Repository-owned Neon saved-query templates live in `database/queries/`. The
queries apply explicit ordering and Australia/Perth reporting dates; a view does
not guarantee its own row order. Full referrer URLs and identifiers are private
operational data and remain confined to Neon and the protected analytics route.

Browser identifiers rotate on their 12-month calendar anniversary. Vercel calls
the protected `GET /api/visit-retention` function daily at 18:15 UTC (02:15 in
Australia/Perth) and supplies the server-only `CRON_SECRET` authorization. The
cleanup deletes visits whose start time is older than Postgres `INTERVAL '12
months'`; the foreign key removes their page views through `ON DELETE CASCADE`.
The same cleanup removes exclusion markers after their final retained visit has
expired.
Vercel Cron schedules run only on production deployments; the protected
retention function was also exercised directly during preview setup.

## Preview Data Import Cutoff

Preview was seeded from Production for owner UI testing on 29 September 2026.
The selection included visitors with visits from **1 June 2026 at 00:00 AWST**
up to the source snapshot cutoff, together with their retained visit histories,
page views, interaction/enquiry events and visitor exclusions.

- **Last successful cutoff:** `2026-09-29T05:14:07.327529Z`
  (`2026-09-29 13:14:07.327529` in Australia/Perth).
- **Imported:** 770 visitors, 946 visits, 1,297 page views, 65 events and five
  visitor exclusion markers. The visit histories included 278 paid visits;
  the events included 13 successful-form, email-link or phone-link enquiries.
- Existing Preview data was retained; matching record IDs were updated.
  Production was read in a read-only transaction. No report reconciliation or
  UI verification was performed, as requested.

For a future incremental refresh, use the cutoff above as the starting point.
Include linked parent records and upsert existing IDs so new activity on an
already imported visit can be copied too. Update this cutoff after the next
successful import.
