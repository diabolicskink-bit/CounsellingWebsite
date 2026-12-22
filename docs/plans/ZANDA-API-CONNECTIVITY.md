# Zanda API Connectivity Architecture

**Vive Counselling · 17 December 2026**

The [server client](../../src/server/zanda/client.ts) supplies the practice schedule, review, [practice report](#practice-report), client pages, billing and [morning email](../reference/SYSTEM.md#morning-briefing) for one Australian practice. Its only write is a confirmed [follow-up status](#follow-up-status) change. The separate [manual connection check](../../scripts/qa/check-zanda.mjs) requests at most one practice location and reads no client records.

## Where the connection belongs

Today, [the enquiry handler](../../api/enquiry.ts) delivers appointment and consultation requests through Resend. [Website analytics](../reference/SYSTEM.md#analytics-and-data-meaning) uses a separate Neon database. Neither flow needs Zanda. Keep both working with the key absent, revoked or rate limited.

```text
Owner runs the check          Deployed dashboard             Local dashboard
scripts/qa/check-zanda.mjs    middleware.ts Basic Auth       scripts/dev/zandaPlugin.ts
         |                             |                     same-origin loopback only
         |                             +----------+----------+
         |                                        v
         |                     api/analytics/appointments.ts
         |                     validates the request, returns the contract or a failure category
         | checkConnection()                      | named operation
         +------------------+---------------------+
                            v
                  src/server/zanda/client.ts names the operations
                  services/ assembles the agenda, review, client file and billing
                  endpoints/ builds typed requests and normalises validated records
                            |
                  src/server/zanda/transport.ts
                  checks envelopes and applies each endpoint’s raw cache policy
                            | GET or client status PATCH over HTTPS
                            v
                  Zanda Australian API v1
```

The caller supplies the key and `fetch` once per [client](../../src/server/zanda/client.ts). The [transport](../../src/server/zanda/transport.ts) shares authentication, deadlines, rate limits, linked lookups and raw caches across operations. The [envelope guards](../../src/server/zanda/models.ts) validate resources and pages. [Pagination](../../src/server/zanda/pagination.ts) handles complete lists and resumable batches.

Each [endpoint module](../../src/server/zanda/endpoints/index.ts) owns its request inputs, query construction, raw response fields, validation, normalisation and cache policy. Change provider field names here. Services receive closed TypeScript models and select only the fields needed for each operation.

| Resource | Operations and interpretation |
| --- | --- |
| [Appointments](../../src/server/zanda/endpoints/appointments.ts) | Read one booking, linked bookings, a Perth date range or a client’s history. List each booking once by ID, keep seconds for ordering and preserve unavailable links. |
| [Personal appointments](../../src/server/zanda/endpoints/personalAppointments.ts) | Read active blocks by Perth start date from the [separate personal calendar endpoint](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json). The Today schedule uses times and titles. The morning email uses only the start and title. |
| [Profiles](../../src/server/zanda/endpoints/profiles.ts) | Read client profiles, resolve active custom statuses and update a client’s status. Separate the API ID from the number staff use and interpret names, contact details and custom fields. |
| [Invoices](../../src/server/zanda/endpoints/invoices.ts) | Read linked invoices, invoices by issue date, a practice batch or a client’s active invoices. Calculate totals in cents and convert session timestamps to Perth time. |
| [Payments](../../src/server/zanda/endpoints/payments.ts) | List active payments by inclusive [receipt dates](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json). Keep each payment once by ID and return only its date and signed cents. These pages are uncached. |
| [Notes](../../src/server/zanda/endpoints/notes.ts) | List client or practice notes and read one note’s text fields. Leave attachments and drawings out. |
| [Locations](../../src/server/zanda/endpoints/locations.ts) | Validate a single page for the connection check and discard its contents. |

The [agenda](../../src/server/zanda/services/agenda.ts), [practice review](../../src/server/zanda/services/practiceReview.ts), [client file](../../src/server/zanda/services/clientFile.ts) and [billing](../../src/server/zanda/services/billing.ts) own the practice rules and dashboard projections. Shared [session rules](../../src/shared/zanda/session.ts) and [invoice rules](../../src/shared/zanda/billing.ts) also run in the browser.

Expose named methods only. Keep the client and transport out of React, prerendering and middleware. The [shared request contract](../../src/shared/zanda/api.ts) builds URLs and parses the allowed queries for the [appointments handler](../../api/analytics/appointments.ts). The [appointment](../../src/shared/zanda/appointments.ts), [client](../../src/shared/zanda/client.ts) and [billing](../../src/shared/zanda/billing.ts) contracts define dashboard requests, response models and response checks. The local Vite plugin hosts the same handler. In development only, a continuity request can carry a [trace header](../../src/dashboard/practice/ContinuityDiagnostics.tsx) so the page can show the plugin’s timing of each Zanda call, without payloads or identifiers. The practice key authenticates Vive to Zanda and says nothing about the visitor.

## Request caching and limits

Each endpoint pairs its response guard with an optional lifetime and entry limit. Omit the policy to keep a new endpoint uncached. The [cache](../../src/server/zanda/cache.ts) keeps the original parsed JSON, including fields omitted from the dashboard. This can include contact information, alerts, dates of birth, booking notes and billing details. Nothing is written to disk, Neon or browser storage.

One client serves the local Vite process or a warm deployment instance. The handler replaces the client when its credential changes. An access refusal clears its caches. Identical reads of cacheable endpoints share work in progress. The key includes the resource ID or sorted query parameters, including filters, page size and cursor. Failed reads and pages from cursor walks are discarded. Expiry is checked on access as well as by timer. At capacity the oldest entry is evicted.

Dashboard **Refresh** and retries send `x-zanda-refresh: 1`. A refresh bypasses completed entries for the operation and its linked reads and replaces them on success. The client page passes the refresh through to its subsequent file request. Booking membership checks, note lists, note details and the manual connection check always go directly to Zanda. Both HTTP boundaries retain `no-store`.

The client limits outbound calls to 100 starts in a rolling minute. A 429 pauses new calls for the provider's `Retry-After` delay, or one minute without a usable delay. Refresh cannot override the limit. There is no automatic retry. Other instances and integrations can consume the same allowance.

## Today and Schedule

[Today](../../src/dashboard/overview/OverviewPage.tsx) combines independent schedule, personal calendar, task, caseload, balance and website reads. [Schedule](../../src/dashboard/overview/SchedulePage.tsx) requests only the two calendars. The server accepts a [seven-day window](../../src/shared/zanda/appointments.ts) beginning between 28 days before and 35 days after today in Perth. This matches the watch period for session tasks and the six rolling weeks in the diary. The day selection uses the same response.

Include overnight sessions from the previous date and personal blocks starting up to seven days before the range. Clip each to the day shown. Highlight overlaps and count the time once. Show breaks of at least 30 minutes between bookings only when both reads succeed. A break does not establish bookable availability.

## Client page

The [client page](../../src/dashboard/practice/client/ClientPage.tsx) opens at one booking. It first requests the appointment, linked clients and booking invoices. The [client file](../../src/server/zanda/services/clientFile.ts) rechecks the appointment and its client IDs before making any client-specific reads. The server derives all filters from the verified booking and its client. A failure here leaves the booking visible. Session is the default view. Notes, History, Billing and Profile use the `view` parameter. The [return link](../../src/dashboard/practice/navigation.ts) preserves validated list filters, dates and sort choices. Searches stay in page memory.

- Read the [client profile](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) and walk the client's active appointments and their notes listing in full. An incomplete or unverifiable list is returned as unavailable, never as empty. Withdrawn bookings without a time are skipped.
- The notes listing gives names, types, statuses, dates and links without text, newest activity first. The server prefers the booking’s latest linked completed clinical note, then its linked draft. If there is neither, it uses the latest dated clinical note through the booking day. It checks the note's client again on the detail. Other notes load one at a time through a separate request that rechecks membership and the note's client.
- Read the client’s active invoices across all pages. Verify client ownership and deduplicate by invoice ID before deriving both the unpaid list and the invoice summaries for History. Match bookings by ID in either direction. A shared invoice needs a matching booking on the invoice. If the read is incomplete or ownership cannot be verified, keep the bookings visible with invoice data unavailable.
- The practice uses neither forms nor referrals, so the page reads neither.
- After live verification, reuse eligible profile, session and invoice responses. Client-specific lists have separate cache keys and must match the requested client before retention. Keep clinical note text and client details out of page titles, tracking, diagnostics and persistent storage.

## Practice billing

The [billing operation](../../src/server/zanda/services/billing.ts) scans active invoices across all clients and practitioners in descending ID order. It checks the linked appointment time, email timestamp and remaining balance. The [invoice response](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) gives the appointment start. For candidates that started within the last 24 hours or lack a usable start, the server checks the booking’s end time, allowing for midnight. It skips future sessions, sessions in progress and invoices without a linked appointment.

Each request processes up to five pages of 100 invoices and returns the [billing fields](../../src/shared/zanda/billing.ts) for eligible rows. The dashboard continues automatically using an opaque cursor in the `x-billing-cursor` header. It retains partial results on failure and allows manual continuation. No date range limits the scan. Paid invoices qualify only if they lack an email record. An invalid email timestamp leaves the invoice unverified. An invalid due date retains an unpaid balance but prevents a definitive overdue count.

Today uses one batch with [Zanda’s unpaid filter](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) (`isPaid=false`) for both the balance and the unsent invoice list. It deduplicates by invoice number. For unpaid invoices with no recorded email it also returns the client name, session date, invoice number and balance. If another page exists or any record could not be verified, the summary is labelled partial. The full scan starts only when Billing opens.

## Practice report

The [report service](../../src/server/zanda/services/practiceReport.ts) reads active appointments and payments across the selected dates and the preceding equal period. It returns [daily totals and period breakdowns](../../src/shared/zanda/practiceReport.ts) without names, identifiers, notes or raw labels. Appointment and invoice scans use windows of up to 120 days. When both periods have fully invoiced sessions, the fee comparison first values the change in session count at the prior average fee. The remainder reflects the change in average fees, including session mix.

- Count ended, completed client bookings of 30 minutes or more once by booking ID. Shorter completions have a separate count. Attendance divides held sessions by held sessions plus late cancellations and no-shows. Only those last two categories contribute missed time. Ignore personal and rescheduled bookings.
- Count frequency, overlap and initial clients by a single linked client ID. A couple on a shared profile counts once. In each period a client counts as initial once if any qualifying completed session carries the `Initial Appointment` flag. Invoice wording and prior attendance do not change this count.
- The [invoice reader](../../src/server/zanda/services/reportInvoices.ts) matches invoice IDs linked to completed sessions. It scans by issue date and looks up at most 12 unmatched IDs directly to catch invoices issued outside the range. A shared invoice needs a matching appointment link. Unverified links suppress affected amount totals. Sessions with no active invoice remain in the count and suppress the affected hourly rate.
- Match the words individual or couple, including plurals, in the linked invoice items. Conflicting labels stay in **Other or unclear**. Where the items give no type, try the current client type for up to 48 distinct profiles, most recent bookings first, to leave room within the request limit. Unresolved sessions also stay in **Other or unclear**.
- Charges, payments to date, balances owing and credits use the whole active invoices for those sessions. The separate receipts series counts all active payments by `receivedAt`, including earlier work and unallocated money. An incomplete payments read leaves this series unavailable.

## Client continuity

[Clients](../../src/dashboard/practice/clients/ClientsPage.tsx) covers the current caseload. [Reports](../../src/dashboard/practice/report/PracticePage.tsx) loads Retention and History separately. These views use date-range reads and a single linked Zanda profile per client session of at least 30 minutes. They never request individual appointment histories. Only the `Initial Appointment` flag marks an initial session. Shared couples profiles count once.

### Clients and Today

The [current report](../../src/server/zanda/services/currentContinuity.ts) counts active clients over 42 Perth dates ending today and bookings over 42 dates beginning today, including sessions underway. Its six consecutive seven-day blocks include future clients. Forward coverage uses only clients who have attended in the active window.

- The [client roster](../../src/dashboard/practice/clients/ClientRoster.tsx) shows each client immediately after a completed session when no further booking appears in the diary. From the third Perth calendar day after the last completed visit, the row appears first with other highlighted clients. A new booking moves the client into the booked list. Missing outcomes withhold suggestions.
- Missed and cancelled appointments appear once their time passes. They retain the last completed visit as the starting point when available, otherwise their own date. With at least three distinct visit dates, the median of up to six intervals between distinct attendance dates gives context only. An older read extends the lookback to 180 days. A failure hides usual gaps while preserving the list. The owner judges whether a gap was planned.
- Both views check profiles for follow-up in priority order. Clients and the on-demand client finder also look up names for people with upcoming bookings, soonest first. The roster shows each person once with their last completed visit, next booking, any additional bookings and their usual gap. **New clients** includes people with a flagged first booking or awaiting a second session.
- Limit new profile requests to 48 per load and start no further batches after 20 seconds. **Check remaining profiles** reuses cached reads to reach later clients. Unverified follow-ups appear separately with dates and available links. Bookings with missing names stay visible but cannot match a name search.

### Follow-up status

Clients and Today exclude **On Hold** and **Closed** from their individual follow-up lists. Changes made directly in Zanda appear on a fresh read. A client who returns to Active can qualify again. The profile status has no effect on attendance or booking totals, historical results, billing or tasks for incomplete sessions.
 The opening count is the active group on the eve of the month. Joined counts only people outside it who attended this month. A repeated initial flag on an active profile does not add another person.
1. **Set status** opens a confirmation for one named client on the Clients page. The dashboard sends a same-origin JSON `PATCH /api/analytics/appointments` containing the appointment ID, target label and a server-issued check bound to the Perth day, booking, profile ID, display name and current status. Hosted requests require dashboard authentication. Vite also requires a local loopback connection.
2. The server rechecks the current diary and profile. A new booking, a different last appointment, a changed profile or an archived record stops the action. It resolves exactly one active matching label from `GET /api/v1/custom-statuses`, ignoring case and surrounding spaces.
3. The only field sent to [Zanda’s client update endpoint](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) at `PATCH /api/v1/client-profiles/clients/{id}` is `customStatusId`. After an attempt the server invalidates that profile in its local cache. The dashboard removes the row only after the response confirms the client, status ID and name. There is no automatic retry. Check uncertain outcomes directly in Zanda.

### History

The [history report](../../src/server/zanda/services/continuityHistory.ts) defaults to 12 calendar months through yesterday in Perth. It reads appointments and invoices in paginated windows of up to 120 days. Only aggregates reach the dashboard.

- **Seen** counts clients with a completed session in the month. **Active** counts clients seen over the 42 dates ending at the monthly cutoff. **Back after a gap** counts those inactive at the start who attended without a flagged initial that month. **Became inactive** counts those active at the start and inactive at the cutoff. Inactivity alone cannot establish that counselling ended.
- Income per client divides invoiced fees on completed linked sessions by distinct clients seen in the range. The [Practice invoice reader](../../src/server/zanda/services/reportInvoices.ts) checks invoice membership and attribution. Confirmed sessions without active invoices contribute zero fees. Missing checks suppress affected amounts, including when the invoice scan reaches 25 seconds from the start of the request.
- Each client's first flagged completion within the selected dates starts follow-up, which can extend beyond those dates up to yesterday or day 365. Only complete 90-day observations with known outcomes contribute to the single-visit share, visit distribution, median first-to-last span and average fees per starter. A single visit spans zero days. A separate median covers repeat visits only.
- The longer view reports time observed so far, including recent starts. Each milestone checks attendance in the 30 days ending on day 30, 60, 90, 180 or 365. Each denominator requires that entire window and known outcomes. Incomplete later reads preserve the monthly report.

### Retention

The [Retention report](../../src/server/zanda/services/continuity.ts) follows clients from their first completed `Initial Appointment` in the selected months. It shares the [month picker](../../src/dashboard/practice/report/ReportPeriod.tsx) with History. [Appointment reads](../../src/server/zanda/services/reportAppointments.ts) cover up to 120 days per paginated range. Follow-up extends only as far as needed, up to 180 days from the latest start or yesterday in Perth. Only [aggregates](../../src/shared/zanda/continuity.ts) leave the server.

- Count one start per linked profile in the selection, regardless of earlier attendance. A later completed flag counts as another visit for the same profile. Count completed sessions from the flagged start through day 28, 90 or 180 inclusive. The default 90 days matches the History fee and frequency measures. Switching windows uses the loaded response.
- Include a profile in rates only once the chosen day has ended in Perth and attendance is known. A failed extension preserves windows already covered. The start-month table and headline use the same eligible clients. Second visits by day 28, 90 and 180 use the same group within the selected window.
- For the first six visits show reach, continuation to the next visit and the median gap among those returning. Each transition counts a client with one or more cancelled, late-cancelled or missed bookings once, and records whether they resumed before the deadline. Ignore rescheduled slots. Median engagement among returners uses the last completion within the window, including visits after the sixth. These measures cannot establish why care ended.
- For starts still inside the window, show completed returns separately from second visits booked in the next 42 days including today. Distinguish missing or uncertain records from no second booking. Break out unbooked starts at least three days old. All statuses contribute to reporting. Only Clients and Today apply status exclusions for follow-up.

## Practice review

The [review operation](../../src/server/zanda/services/practiceReview.ts) supports [Session tasks](../../src/dashboard/overview/TasksPage.tsx) and Today. It reads active appointments and `Clinical` notes by [activity date](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) in parallel from the start of the Perth day 28 days ago through today. The review requires a complete appointments list. A failed notes read leaves the other checks available and returns `notesChecked: false`.

- An ended client booking still `Pending`, `Confirmed`, `Arrived` or `Undetermined` has no outcome. Client pages prepare from the last `Completed` session, so this also keeps the next catch-up accurate.
- A `Completed` booking of at least 30 minutes needs a completed clinical note linked to that appointment, and at least one linked invoice. Zanda's null invoice collection means none; a missing collection or malformed link is unverified. Shorter bookings, such as a free consult, are checked for an outcome only. An unrecognised outcome, missing booking ID or conflicting client on a completed clinical note also warrants a separate check. Return the date, time and reason for review.
- Personal appointments are ignored. The practice runs no group appointments, so the review has no group handling.

Profiles are read, through the shared profile cache, only for clients the result names. The review uses the uncached notes listing to match clinical notes to appointments. The API IDs match the booking and client. Staff links use the [profile’s `clientNumber` and the draft’s `noteNumber`](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) in `/Profile/{clientNumber}/Notes#cp{noteNumber}`. Without a unique matching draft and a valid note number, Today omits the fragment. Without a single identifiable client and a valid client number, it keeps the client page link. This requires no note-detail request or note text.

## Credential boundary

[Zanda permits one active key per practice](https://zandahealth.com/support/integrations/zanda-api/). That key can read clinical material and change records. Vive restricts writes to the [follow-up status](#follow-up-status) operation. Anyone who obtains the key retains its wider privileges.

| Context | Handling of `ZANDA_API_KEY` |
| --- | --- |
| Automated tests | Inject a fake key and a substitute for `fetch`. Never read the developer's environment. |
| Manual local check | Supply the secret to the Node process for that run only. Keep it out of command arguments, source, documentation, shell history and Vite. |
| Local dashboard | The server can read `ZANDA_API_KEY` from `.env.development.local`. |
| Builds and Vercel Preview | Require no credential or live calls. Leave the practice key out of Vercel Development and Preview, including `staging`. |
| Vercel Production | Leave unset until a deployed feature needs it. Then use a Production-scoped [Secret](https://vercel.com/docs/environment-variables/sensitive-environment-variables), with no `VITE_` prefix. Read it only when the server operation runs. |

[Vercel project variables](https://vercel.com/docs/environment-variables) can be available to builds and functions. A server module boundary does not isolate a secret from other code in the same deployment. Reassess that exposure before introducing the key to Production. If the practice requires isolation from the website project, put the credential and approved operations in a separate service.

## First operation

The script reads `process.env.ZANDA_API_KEY` and passes it as `apiKey` alongside `globalThis.fetch`. The call `createZandaClient({ apiKey, fetch }).checkConnection()` takes no request parameters and makes one [list locations](https://zandaapi.zandahealth.com/docs/api/get-locations/) request.

| Request property | Value |
| --- | --- |
| Method and fixed URL | `GET https://zandaapi.zandahealth.com/api/v1/locations?pageSize=1` |
| Authentication | `X-API-Key` supplied by the client |
| Response format | `Accept: application/vnd.zandaapi+json` to omit navigation links |
| Practice time | `X-Time-Zone: Australia/Perth` |
| Network policy | Use `redirect: "manual"` and `cache: "no-store"`. Apply a five-second deadline through the end of the response body. |

Use the [Australian regional URL](https://zandaapi.zandahealth.com/docs/) in code. The example host in Zanda's guide is a placeholder. Never forward the key to a redirect target or a URL from a response.

1. Reject a missing or blank key before network access. Do this when called so an unrelated import cannot interrupt the site.
2. Require HTTP 200 and the requested JSON media type, allowing a charset parameter. Decode the body as unknown and check the [OpenAPI v1](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) collection shape at runtime.
3. Expect `pageSize` equal to `1` or `"1"`, boolean `hasNextPage` and an `items` array with at most one entry. An empty list passes. If present, `items[0].data` must contain strings for `name` and `serviceModality` and a boolean for `isActive`. Ignore additional fields. Discard the record and any cursor immediately.
4. Return only `{ type: "connected" }` or a classified failure. The script prints the result category and exits zero on success or non-zero on failure. Never follow a second page.

Success confirms access to locations at that moment. Practice identity and access to other operations remain unverified.

## Failure and privacy contract

Return a failure with `type` set to `"failed"` and one of the following `reason` values. Only a rate limit can include `retryAfterSeconds`. This keeps failures distinct from successful empty responses.

| Reason | Trigger | Caller action |
| --- | --- | --- |
| `configuration` | Key absent or invalid as a header | Check secret provisioning. |
| `access` | 401 or 403 | Check the key and practice account status. Stop requesting. |
| `rate_limited` | 429 | Defer further requests. Use the delay if the client parsed a non-negative integer from `Retry-After`. |
| `timeout` | Request deadline expired | End the attempt and report the timeout. |
| `unavailable` | Network failure or 5xx | Report temporary unavailability. A 503 can also mean an operation is disabled. |
| `rejected` | Redirect, other unexpected HTTP status (including 404) or an invalid appointment ID refused before sending | Review the request against the current reference. |
| `invalid_response` | Unexpected media type, malformed JSON, incompatible structure or an unusable list cursor | Check for provider changes before using the result. |
| `page_limit` | A list exceeds its page limit, including the one-page client invoice limit | Treat the result as unavailable. |

The appointments API passes only the failure category to the dashboard, without `retryAfterSeconds`. If an individual profile or invoice lookup fails, the page keeps the booking and shows the missing entry as unavailable. Each operation has its own stop signal. A rate limit or access refusal stops new batches across both linked resources for that operation. Batches already in flight can finish.

Keep raw errors, response bodies, headers, URLs, identifiers and cursors out of diagnostics. Discard error bodies without parsing them. If operational logging becomes necessary, allow only the operation name, result category, numeric HTTP status and elapsed time. Keep raw Zanda data out of tracking, email and persistent storage. Return only the fields defined by each operation.

The [morning briefing](../../api/morning-briefing.ts) uses a fresh client and the single-day agenda operation. The owner approved emailing start times, client display names and personal titles to one fixed inbox. Booking and personal notes stay out of the message. The job makes no automatic Zanda retries.

[Zanda's rolling limits](https://zandaapi.zandahealth.com/docs/#rate-limiting) are 100 requests per key per 60 seconds and 1,000 per IP per five minutes. Other consumers may share that allowance. The base client never retries automatically. A future recurring caller must honour `Retry-After`, use bounded backoff with jitter when it is absent, and account for concurrent function instances.

If the key is exposed, revoke it in Zanda immediately. For planned replacement, coordinate all consumers first because the old key must be revoked before issuing the new one. Replace the secret, redeploy affected consumers and repeat the check. [Changes to Vercel variables apply to new deployments](https://vercel.com/docs/environment-variables), so rolling back code cannot restore a revoked key.

## How to verify the implementation

Use the [client tests](../../tests/node/zanda/client.test.mjs), [client file tests](../../tests/node/zanda/client-file.test.mjs), [review tests](../../tests/node/zanda/review.test.mjs) and [appointments handler tests](../../tests/node/zanda/appointments-handler.test.mjs) with synthetic responses. Keep the live script outside automated test and build commands.

- Verify that missing configuration makes zero requests. Check the exact destination, GET method, required headers, redirect policy and deadline with a fake key.
- Exercise empty and populated pages, including a page with a next cursor. The connection check reads a single page. The weekly list and a client's bookings, invoices and notes must follow valid cursors or fail if incomplete. Billing can resume after five pages.
- Verify the private handler and local access checks, appointment identity, time boundaries, linked record failures and billing totals.
- Exercise [status changes](../../tests/node/zanda/follow-up-status.test.mjs) with simulated responses. Check both lists, stale confirmations, the exact outgoing PATCH body and partial failures.
- Simulate denied access, rate limiting with and without a delay, redirects, server failure and a stalled body. Assert the failure category and absence of retries.
- Put distinct synthetic secrets and record values in headers, bodies and thrown errors. Confirm none appear in the result, console output or error stream.

An optional owner-run live check verifies only the [local process](../reference/SYSTEM.md#manual-zanda-connection-check) against Zanda. A later deployed feature needs its own verification of access control, secret configuration and fallback behaviour.

## Future public features

[Practitioner availability](https://zandaapi.zandahealth.com/docs/api/get-practitioner-availability/) is a possible public use. Its dedicated endpoint avoids reading appointment or client lists. A future operation could take a bounded time range, use server-selected practitioner and location IDs and return only start and end times. Zanda accepts up to 31 days, includes past time if requested and ignores online booking settings. Service duration, buffers and which times Vive offers remain feature decisions. A failed lookup must leave the existing enquiry form usable.

For time filters, [Zanda expects](https://zandaapi.zandahealth.com/docs/#date--time-handling) local `YYYY-MM-DDTHH:mm:ss` values without an offset and returns timestamps with offsets. The endpoint keeps its filters and sort order when following the opaque `nextCursor` through a bounded number of pages.

Treat booking as a separate design. [Creating an appointment](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) schedules a reminder by default. Supplying billable items can raise an invoice. Resolve client matching, concurrent bookings, duplicate submissions and uncertain write outcomes before enabling any write. Recheck the [beta release notes](https://zandaapi.zandahealth.com/docs/changelog/) when extending the client.
