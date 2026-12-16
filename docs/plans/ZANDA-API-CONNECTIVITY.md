# Zanda API Connectivity Architecture

**Base client implemented · 16 December 2026 · Vive Counselling**

The [server-only TypeScript client](../../src/server/zanda/client.ts) checks connectivity for one Australian Zanda practice. Its first operation verifies that Vive can authenticate and recognise a valid response by requesting at most one practice location. It reads no client records.

The [on-demand Node script](../../scripts/qa/check-zanda.mjs) checks connectivity. The [Overview handler](../../api/analytics/appointments.ts) reads appointments for today and the following seven calendar days in Perth. Opening a booking loads a private session briefing. These read-only features were verified with synthetic responses only.

## Where the connection belongs

Today, [the enquiry handler](../../api/enquiry.ts) delivers appointment and consultation requests through Resend. [Website analytics](../reference/SYSTEM.md#analytics-and-data-meaning) uses a separate Neon database. Neither flow needs Zanda. Keep both working with the key absent, revoked or rate limited.

```text
Owner runs the check          Deployed Overview              Local Overview
scripts/qa/check-zanda.mjs    middleware.ts Basic Auth       scripts/dev/zandaPlugin.ts
         |                             |                     same-origin loopback only
         |                             +----------+----------+
         |                                        v
         |                     api/analytics/appointments.ts
         |                     validates the query, returns the contract or a failure category
         | checkConnection()                      | named operation
         +------------------+---------------------+
                            v
                  src/server/zanda/client.ts and briefing.ts
                  map records to src/contracts/appointmentContract.ts
                            |
                  src/server/zanda/transport.ts
                  key, headers, deadline, pagination and failure categories
                            | GET over HTTPS
                            v
                  Zanda Australian API v1
```

The caller supplies the key and `fetch` when it constructs the client, following the dependency injection used by [enquiry delivery](../../src/server/enquiry/delivery.ts). The [transport](../../src/server/zanda/transport.ts) keeps request construction, authentication, the deadline, pagination, linked-record lookups and failure classification private. The [client](../../src/server/zanda/client.ts) holds the operations. Each one owns its query, its response checks and the fields it returns. Split operations into their own files only when the client grows hard to read.

Expose named methods only. Callers cannot supply a URL, path, HTTP method, headers or arbitrary query parameters. Keep the client and transport out of React, prerendering and middleware. The [appointments handler](../../api/analytics/appointments.ts) owns its query rules and response, and the [contract](../../src/contracts/appointmentContract.ts) defines the shape the dashboard receives. The local Vite plugin hosts that same handler rather than reimplementing it. The practice key authenticates Vive to Zanda and says nothing about the visitor.

## Session briefing

The [booking page](../../src/pages/analytics/AppointmentPage.tsx) first requests the appointment, linked clients and booking invoices. A separate [client briefing](../../src/server/zanda/briefing.ts) rechecks the appointment and its client IDs before making any client-specific reads. The server derives all filters from the verified booking and selected participant. A failure here leaves the appointment visible.

- Look back through up to 25 earlier active appointments, excluding future dates. Show the latest five and use the last one marked `Completed` for the clinical note. Look ahead through ten bookings and show up to two follow-ups.
- Request up to ten [clinical notes](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) for that session and client, newest first. Prefer a completed note and use a labelled draft when only drafts match. Check both links again on the selected note before returning its text. Never substitute another session’s note.
- Show the three most recent forms with status and dates. Count other overdue active invoices separately from the current booking. Withhold the overdue total if the page is incomplete or the amounts cannot be verified.
- Keep these responses private and uncached. Neither clinical note text nor client details belong in the page title, tracking, diagnostics or persistent storage.

## Practice billing

The [billing operation](../../src/server/zanda/billing.ts) scans active invoices across all clients and practitioners in descending ID order. It checks the linked appointment time, email timestamp and remaining balance. The [invoice response](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) gives the appointment start. For candidates that started within the last 24 hours or lack a usable start, the server checks the booking’s end time, allowing for midnight. It skips future sessions, sessions in progress and invoices without a linked appointment.

Each request processes up to five pages of 100 invoices and returns the [billing fields](../../src/contracts/billingContract.ts) for eligible rows. The dashboard continues automatically using an opaque cursor in the `x-billing-cursor` header. It retains partial results on failure and allows manual continuation. No date range limits the scan.

Overview requests a separate balance summary. It uses one batch with [Zanda’s unpaid filter](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) (`isPaid=false`), deduplicates by invoice number and returns aggregate amounts and counts only. If another page exists or any record could not be verified, the summary is labelled partial. The full scan starts only when Billing status opens.

## Credential boundary

[Zanda permits one active key per practice](https://zandahealth.com/support/integrations/zanda-api/). That key can read clinical material and change records. Restricting the client to GET limits what Vive's code does. Anyone who obtains the key retains its wider privileges.

| Context | Handling of `ZANDA_API_KEY` |
| --- | --- |
| Automated tests | Inject a fake key and a substitute for `fetch`. Never read the developer's environment. |
| Manual local check | Supply the secret to the Node process for that run only. Keep it out of command arguments, source, documentation, shell history and Vite. |
| Local Overview | The server can read `ZANDA_API_KEY` from `.env.development.local`. Overview can request [full appointment records](../reference/SYSTEM.md#http-interfaces) on demand. |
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
| `page_limit` | A list still had more pages after ten pages of 100 | Narrow the query rather than reading further. |

The appointments API passes only the failure category to the dashboard, without `retryAfterSeconds`. If an individual profile or invoice lookup fails, the page keeps the booking and shows the missing entry as unavailable. Each operation has its own transport. A rate limit or access refusal stops new batches across both linked resources for that operation. Batches already in flight can finish.

Keep raw errors, response bodies, headers, URLs, identifiers and cursors out of diagnostics. Discard error bodies without parsing them. If operational logging becomes necessary, allow only the operation name, result category, numeric HTTP status and elapsed time. Keep raw Zanda data out of tracking, email and persistent storage. Only the explicit raw JSON view on private Overview requests full appointment records.

[Zanda's rolling limits](https://zandaapi.zandahealth.com/docs/#rate-limiting) are 100 requests per key per 60 seconds and 1,000 per IP per five minutes. Other consumers may share that allowance. The base client never retries automatically. A future recurring caller must honour `Retry-After`, use bounded backoff with jitter when it is absent, and account for concurrent function instances.

If the key is exposed, revoke it in Zanda immediately. For planned replacement, coordinate all consumers first because the old key must be revoked before issuing the new one. Replace the secret, redeploy affected consumers and repeat the check. [Changes to Vercel variables apply to new deployments](https://vercel.com/docs/environment-variables), so rolling back code cannot restore a revoked key.

## How to verify the implementation

Use the [client tests](../../tests/node/server/zanda.test.mjs), [briefing tests](../../tests/node/server/briefing.test.mjs) and [appointments handler tests](../../tests/node/analytics/appointments-handler.test.mjs) with synthetic responses. Keep the live script outside automated test and build commands.

- Verify that missing configuration makes zero requests. Check the exact destination, GET method, required headers, redirect policy and deadline with a fake key.
- Exercise empty and populated pages, including a page with a next cursor. Only the connection check stops after one page. The weekly list must follow valid cursors or fail if incomplete.
- Verify the private handler and local access checks, appointment identity, time boundaries, linked record failures and billing totals.
- Simulate denied access, rate limiting with and without a delay, redirects, server failure and a stalled body. Assert the failure category and absence of retries.
- Put distinct synthetic secrets and record values in headers, bodies and thrown errors. Confirm none appear in the result, console output or error stream.

An optional owner-run live check verifies only the [local process](../reference/SYSTEM.md#manual-zanda-connection-check) against Zanda. A later deployed feature needs its own verification of access control, secret configuration and fallback behaviour.

## Future public features

[Practitioner availability](https://zandaapi.zandahealth.com/docs/api/get-practitioner-availability/) is a possible public use. Its dedicated endpoint avoids reading appointment or client lists. A future operation could take a bounded time range, use server-selected practitioner and location IDs and return only start and end times. Zanda accepts up to 31 days, includes past time if requested and ignores online booking settings. Service duration, buffers and which times Vive offers remain feature decisions. A failed lookup must leave the existing enquiry form usable.

For time filters, [Zanda expects](https://zandaapi.zandahealth.com/docs/#date--time-handling) local `YYYY-MM-DDTHH:mm:ss` values without an offset and returns timestamps with offsets. The transport preserves filters and sorting, uses the opaque `nextCursor` on the same fixed endpoint and bounds the number of pages.

Treat booking as a separate design. [Creating an appointment](https://zandaapi.zandahealth.com/docs/openapi/zanda-api.json) schedules a reminder by default. Supplying billable items can raise an invoice. Resolve client matching, concurrent bookings, duplicate submissions and uncertain write outcomes before enabling any write. Recheck the [beta release notes](https://zandaapi.zandahealth.com/docs/changelog/) when extending the client.
