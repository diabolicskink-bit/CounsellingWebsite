# Current System

This is the agent's working map of the Vive Counselling application: what it does, how its parts connect, which boundaries affect changes, and where to investigate further. Read the orientation first, then the sections relevant to the task. Detail belongs here when it helps an incoming agent understand, change, or verify the system.

This document describes the current repository implementation and deployment model. Source, configuration, tests, and generated output settle exact implementation questions. A checked-out feature is not proof that it has reached Production; environment-specific observations below are dated and must be rechecked when they affect a release.

[AGENTS.md](../../AGENTS.md) owns working rules and task authorization. [Practice context](PRACTICE.md) provides background facts about Vive and Joel; [writing direction](../guidance/WRITING.md) owns public-copy policy. The [document map](../README.md) routes other documentation. This guide does not establish public wording, visual direction, or reusable design-system API.

After [orientation](#orientation), use the [implementation map](#find-the-relevant-implementation), [routes](#surfaces-and-routes), [rendering](#rendering-routing-and-discoverability), [enquiries](#enquiries-and-contact), [articles](#articles-and-publishing), [analytics](#analytics-and-data-meaning), [runtime/configuration](#runtime-configuration-and-deployment), or [local verification](#working-locally-and-verifying-changes) section.

## Orientation

Vive is a public counselling website with an enquiry service, code-managed articles, and a private dashboard for its owner. Visitors can learn about the practice, read articles and support information, and contact Joel. Appointment and consultation requests are enquiries that Joel follows up; the application does not reserve appointments, take payments, or manage counselling records.

The application uses React, React Router, TypeScript, and Vite. Vercel serves generated public HTML and runs the TypeScript handlers in `api/`. Resend delivers enquiry email. A separate first-party analytics pipeline writes to Neon/Postgres and supplies the website reports at `/dashboard/analytics`. GA4 and Microsoft Clarity are additional, independently configured integrations; they do not supply those reports.

There are three distinct application surfaces:

| Surface | Availability | Purpose |
| --- | --- | --- |
| Public website | Local development and deployed builds | Service information, articles, contact and fees, crisis-support resources, privacy information. |
| Private dashboard | Included in deployed builds, protected by Vercel middleware | The owner's practice overview, client files, billing and website reports. Local Vite serves the appointments handler. Website reporting and hosted authentication require a deployment. |
| Development tools | Vite development mode only | Local article editing, a Markdown document viewer for guidance, reference, project memory and working documents, design-system inspection, and the Codex/Opus test beds. These routes and their Dev navigation are absent from built previews and Production. |

The main flows are:

```text
Page source + route/article metadata -> build-time rendering -> HTML/assets -> browser hydration
Contact form -> /api/enquiry -> Resend -> Joel's email
Browser observations -> visit/event/engagement APIs -> Neon -> protected reporting API -> dashboard analytics
Today, Schedule, Session tasks, Clients, Billing and Reports -> protected appointments API -> Zanda
Production morning cron -> Zanda appointments and Neon totals -> Resend -> Joel's email
Local article editor -> Vite-only write endpoint -> article source file -> next build
```

Useful boundaries to know before starting:

- Public content and the native enquiry form are present in generated HTML before JavaScript runs. The server render happens during the build; this is not a request-time React rendering server.
- `npm.cmd run dev` serves the UI, the local article editor and, through a Vite plugin, the appointments API handler. `npm.cmd run preview` serves built output. Neither command runs the other Vercel `api/` handlers, routing middleware, production redirects, or cron jobs.
- There is no local analytics database. Preview and Production use separate databases, and database migrations are a separate operation from builds and deployments.
- Enquiry delivery does not depend on successful analytics recording. A working UI, a successful local test, or a ready deployment alone does not verify email delivery or live database behaviour.
- Public page content lives in source. The local article editor changes existing article bodies and references; it is not a deployed CMS or a draft-publishing system.

## Find The Relevant Implementation

The [project map](../../README.md) gives a quick tour of the directories. Paths in code spans are relative to the repository root.

| Concern | Start here | What it owns |
| --- | --- | --- |
| Application and route composition | [src/app/App.tsx](../../src/app/App.tsx), [src/app/routes.ts](../../src/app/routes.ts) | Route components, public/private/dev separation, route constants, browser aliases, and the special Fees tracking path. |
| Browser activation and build-time rendering | [src/main.tsx](../../src/main.tsx), [src/app/BrowserApp.tsx](../../src/app/BrowserApp.tsx), [src/app/StaticApp.tsx](../../src/app/StaticApp.tsx), [prerender script](../../scripts/build/prerender-route-metadata.mjs) | Hydration or client rendering, shared app composition, generated route documents and validation. |
| Public pages and navigation | [src/pages/](../../src/pages), [Layout.tsx](../../src/components/Layout.tsx), [src/app/navigation.ts](../../src/app/navigation.ts) | Page content, shared header/footer, navigation data and social destinations. |
| Shared public styles | [Design system](../../src/design-system/index.css), [global styles](../../src/styles.css) | The base layer supplies application defaults. Foundations, composable CSS patterns and React components each have a directory and cascade layer. Page composition and shell styles are unlayered. Each shared item documents its API in source. |
| Page openings | [Hero roles](../../src/design-system/patterns/hero.css), [HeroIntro](../../src/design-system/components/HeroIntro.tsx), [ArticleHero](../../src/design-system/components/ArticleHero.tsx), [SpecialistCounsellingHero](../../src/pages/inclusion/SpecialistCounsellingHero.tsx) | HeroIntro pairs an eyebrow and statement and places the page heading on either. Articles own a breadcrumb and metadata layout. Specialist service pages share their opening actions within Inclusion. |
| Metadata and discoverability | [routeMetadata.json](../../src/app/routeMetadata.json), [routeMetadata.ts](../../src/app/routeMetadata.ts), [structured-data generator](../../scripts/build/route-structured-data.mjs) | Core page and business metadata, article metadata composition, canonical/social tags, JSON-LD and sitemap inputs. |
| Contact and email | [Contact.tsx](../../src/pages/contact/Contact.tsx), [EnquiryForm.tsx](../../src/pages/contact/EnquiryForm.tsx), [enquiry contract](../../src/shared/enquiry/contract.ts), [api/enquiry.ts](../../api/enquiry.ts), [src/server/enquiry/](../../src/server/enquiry) | UI, shared options/limits, request validation, native/JSON responses, email construction and delivery. |
| Zanda connectivity | [Client operations](../../src/server/zanda/client.ts), [client file](../../src/server/zanda/services/clientFile.ts), [resource endpoints](../../src/server/zanda/endpoints/index.ts), [transport](../../src/server/zanda/transport.ts), [shared requests](../../src/shared/zanda/api.ts), [appointment contract](../../src/shared/zanda/appointments.ts), [client contract](../../src/shared/zanda/client.ts), [billing contract](../../src/shared/zanda/billing.ts), [appointments API](../../api/analytics/appointments.ts), [Vite plugin](../../scripts/dev/zandaPlugin.ts) | Upcoming appointments, client pages, billing, request caching and manual connectivity check. |
| Articles | [manifest.ts](../../src/content/articles/manifest.ts), [articles.ts](../../src/content/articles/articles.ts), [article templates](../../src/content/articles/articleTemplates), [ARTICLES.md](../guidance/ARTICLES.md#implementing-and-publishing) | Publication metadata, typed content pairing, Markdown bodies/references, and publishing procedure. |
| First-party collection | [VisitRecorder.tsx](../../src/tracking/visits/VisitRecorder.tsx), [visitSession.ts](../../src/tracking/visits/visitSession.ts), [event contract](../../src/shared/visits/events.ts) | Browser identity, page views, attribution and events. [Visit collection](../../src/server/visits) includes event and engagement writes. |
| Private dashboard | [Routes](../../src/dashboard/routes.ts), [dashboard shell](../../src/dashboard/DashboardShell.tsx), [overview](../../src/dashboard/overview), [practice report](../../src/dashboard/practice/report), [client](../../src/dashboard/practice/client), [billing](../../src/dashboard/practice/billing), [practice helpers](../../src/dashboard/practice) | Today and Reports show Zanda and website data. Client and billing screens use Zanda. |
| Private reporting | [report navigation](../../src/dashboard/analytics/AnalyticsShell.tsx), [website reports](../../src/dashboard/analytics/reports), [report types](../../src/shared/reporting/reports.ts), [response checks](../../src/shared/reporting/validation.ts), [src/server/reporting/](../../src/server/reporting) | Report controls and summaries, runtime response contracts, request selection, SQL and exclusions. |
| Morning email | [Cron handler](../../api/morning-briefing.ts), [agenda](../../src/server/zanda/services/agenda.ts), [analytics reader](../../src/server/reporting/reader.ts), [day plan](../../src/server/briefing/dayPlan.ts), [traffic breakdown](../../src/server/briefing/traffic.ts), [email](../../src/server/briefing/email.ts) | [Today's plan, yesterday's enquiries and website traffic](#morning-briefing). |
| Storage and environment boundaries | [database/README.md](../../database/README.md), [database migrations](../../database/migrations), [middleware.ts](../../middleware.ts), [vercel.json](../../vercel.json) | Migration procedure/schema, private authentication, deployment routing, function packaging and cron schedules. |
| Local tools and verification | [vite.config.ts](../../vite.config.ts), [articleEditorPlugin.ts](../../scripts/dev/articleEditorPlugin.ts), [package.json](../../package.json), [VERIFICATION.md](../guidance/VERIFICATION.md) | Development server integration, local article writes, executable check commands and the supported IDE browser workflow. |

Public write endpoints share origin allowlists, cross-site checks and blocked-request log sanitisation in [request-origin.ts](../../src/server/http/request-origin.ts). Origin headers contain only an HTTP(S) scheme and authority; Referer values must be absolute, credential-free HTTP(S) URLs. Only configured origins may omit the scheme.

[request-body.ts](../../src/server/http/request-body.ts) decodes JSON objects for collection, enquiries and private exclusion updates. Collection and exclusion updates share its content-type and byte-limit checks. These require decimal digits in nonempty `Content-Length` values and measure the UTF-8 size of the raw JSON string or re-serialised body even when the header is absent. [Reporting request validation](../../src/server/reporting/request.ts) applies the same limit and payload checks to visitor and enquiry exclusions, with a distinct ID field for each. Collection and enquiry modules retain their own limits, loopback allowances and native-form handling. Page engagement uses the visits request module. Visit-event collection supports IPv4 loopback for local development and does not require local IPv6 support.

`api/` contains HTTP entry points. Domain validation, delivery and database work live under `src/server/`. [Shared contracts](../../src/shared) group browser and server code by domain. [Date helpers](../../src/shared/dates.ts) serve both reporting and Zanda. `src/server/visit-database.ts` owns the Neon connection shared by visit collection, events, engagement, reporting and retention. Although server code sits beneath `src/`, it is server-owned: public code should consume the shared contracts rather than import database or delivery modules. Handlers and repositories expose dependencies that direct tests can replace without real email or database services.

## Surfaces And Routes

### Public website

| Routes | Functional role |
| --- | --- |
| `/`, `/working-with-joel` | Introduce the practice, practitioner and approach, and help visitors judge fit. |
| `/inclusive-counselling` | Hub for the three specialist/inclusion routes. |
| `/kink-bdsm-counselling`, `/polyamory-enm-counselling`, `/lgbtqia-affirming-counselling` | Dedicated service information for each topic. |
| `/articles`, `/articles/:slug` | Publication index and individual published articles; slugs come from the article manifest. |
| `/contact` | Direct phone/email, session fees, and appointment, consultation or general enquiries. |
| `/crisis-support` | Australian urgent-support resources, official service links and a visible service-check date. Vive is not the crisis-response service. |
| `/privacy-policy` | Public explanation of website tracking, enquiry and counselling information handling. |
| Unknown paths | Not Found, with a generated `404.html` fallback for hosting. |

Public and development pages use the shared layout; the dashboard renders outside the public navigation/footer. The ordinary public information is authored in page components. Contact details and success/failure messages are shared through [src/shared/enquiry/contact.ts](../../src/shared/enquiry/contact.ts). Fees and service statements also appear in page/closing-invitation copy and structured metadata, so a change to an offer needs a consumer search rather than assuming one central pricing record.

[Working with Joel](../../src/pages/working-with-joel/WorkingWithJoel.tsx) uses the practitioner name and portrait from [site metadata](../../src/app/routeMetadata.json). [ApproachTabs](../../src/pages/working-with-joel/ApproachTabs.tsx) renders every explanation in the generated HTML. When the tabs appear after hydration, the page shortens. For visitors who followed a direct link to `#issues-i-work-with`, the component scrolls the focused heading back into view.

`/about`, `/fees`, and `/inclusion` redirect to `/working-with-joel`, `/contact`, and `/inclusive-counselling`. The former article slug `kink-affirming-therapy` redirects to `kink-aware-therapy`. Browser aliases and Vercel redirects are maintained in different sources and must agree.

Fees-labelled navigation and footer links deliberately open `/contact` while passing router state that records a virtual `/fees` page view. The navigation's active state follows that tracked path. A direct Contact visit remains `/contact`; a plain `/fees` redirect does not itself carry the navigation state. Preserve this distinction when changing navigation or attribution.

### Private dashboard

The owner's [dashboard](../../src/dashboard/DashboardShell.tsx) opens on Today. Day-to-day work is grouped separately from Reports and Website. The [workspace](../../src/dashboard/DashboardWorkspace.tsx) keeps the privacy screen open across private route changes. **Hide** or Escape covers the screen until the owner selects **Show dashboard**. This leaves the page in memory and does not sign the owner out. Open dialogs handle Escape first.

**Find client** (Ctrl/⌘ K) loads the [current roster](../../src/dashboard/practice/ClientFinder.tsx) on demand, covering booked clients and eligible follow-ups. It searches display names locally and flags incomplete coverage. [Client links](../../src/dashboard/practice/navigation.ts) restore the schedule week and day, session issue, client filter or billing filter and sort from known history state. Pasted client links return to Today. Personal search terms stay out of history, URLs and API requests.

| Route | Function |
| --- | --- |
| `/dashboard` | [Today](../../src/dashboard/overview/OverviewPage.tsx) shows the current or next session, today's schedule, session tasks, follow-ups, billing, failed forms, 28-day website activity and today's visits. |
| `/dashboard/schedule` | [Schedule](../../src/dashboard/overview/SchedulePage.tsx) combines both calendars by week or day, from four weeks back through six weeks ahead. |
| `/dashboard/tasks` | [Session tasks](../../src/dashboard/overview/TasksPage.tsx) checks ended bookings for missing outcomes, clinical notes, drafts and missing invoices. |
| `/dashboard/clients` | [Clients](../../src/dashboard/practice/clients/ClientsPage.tsx) opens on a searchable roster with follow-up and booking filters. Coverage & diary links to each upcoming week in Schedule. |
| `/dashboard/practice` | [Reports](../../src/dashboard/practice/report/PracticePage.tsx) opens on Summary for sessions, fees, attendance and website activity. Retention follows flagged starts through subsequent visits. History covers monthly movement, engagement and invoiced fees. |
| `/dashboard/client?session=…` | Read-only [client file](../../src/dashboard/practice/client/ClientPage.tsx) with Session, Notes, History, Billing and Profile views. |
| `/dashboard/billing` | [Billing](../../src/dashboard/practice/billing/BillingPage.tsx) groups past-session invoices with a balance or no recorded email. |
| `/dashboard/analytics` | Daily visits, sources, activity and visit journeys. |
| `/dashboard/analytics/pages` | Page views, visits and active time by route. |
| `/dashboard/analytics/referrers` | Arrival hosts, traffic and enquiry visits. |
| `/dashboard/analytics/keywords` | Paid matched-keyword coverage, engagement and enquiry visits. |
| `/dashboard/analytics/enquiries` | Monthly form, phone and email enquiries, with failed sends visible separately. |
| `/dashboard/analytics/excluded` | Review excluded visitors by default. Switch to `?view=enquiries` for a separate list of individually excluded enquiries. |
| `/dashboard/analytics/journey` | One visitor's retained visits, outcomes, path to contact and reading, with visitor and enquiry exclusion controls. `?visitor=` selects the visitor; optional `visit` and `event` set the focus. |

Today, Daily, monthly enquiries and both Excluded lists open the journey page. Its Back button returns to the originating page with its filters. A pasted or new-tab journey link returns to Daily. [Reporting semantics](#reporting-semantics) explains the counts and filters. This is not an enquiry inbox or client-management system. The [website report navigation](../../src/dashboard/analytics/AnalyticsShell.tsx) carries explicit dates and the bot filter between supported reports. Daily and Enquiries use the final day or month of a range. Excluded has independent filters.

### Development tools

- `/article-editor` edits existing article Markdown and structured references. Saving sends `PUT /__dev/article-editor/:slug` to the Vite plugin, which validates an allowlisted slug and rewrites that article's source template. The write endpoint rejects non-localhost Host values and exists only on the Vite development server. Metadata and article registration remain source edits.
- `/documents` renders the Markdown library under `docs/` plus the root, testing and database entry guides. It groups guidance, references, project memory, research and working documents. Its import globs in `src/dev/documents/Documents.tsx` own discovery; skill packages and source files are outside this reader, and it does not edit documents.
- `/codex-tb` and `/opus-tb` are development-only places for page experiments. Their current contents are not public routes or approved future page implementations.
- `/design-system` provides searchable reference material, adjustable examples, snippets, usage and diagnostics. The development-only [Vite plugin](../../scripts/dev/designSystemPlugin.ts) reads the same [source catalogue](../../src/dev/design-system/registrySource.ts) as the CLI and tests. The browser receives the analysis and `@item` documentation without raw application files. [Design](../guidance/DESIGN.md#the-design-system) owns its maintenance.

## Rendering, Routing And Discoverability

### From source to a browser document

`npm run build` validates the configured third-party analytics IDs, typechecks the application/API source, builds browser assets into `dist/`, builds a disposable server bundle into `.prerender/server/`, then runs `scripts/build/prerender-route-metadata.mjs`. The server bundle is a build tool, not a separately deployed application service.

`BrowserApp` uses `BrowserRouter`; `StaticApp` uses `StaticRouter`. Both compose the same `App` within the shared Strict Mode boundary. Article pages are lazy-loaded in the browser and supplied synchronously for build-time rendering so their content is present in the first response.

The prerender script combines core metadata with article-derived routes, renders public page markup, verifies route contracts, and writes page HTML, canonical/social/structured metadata, `sitemap.xml`, `robots.txt`, private dashboard shells and `404.html`. `dist/` and `.prerender/` are generated and ignored by Git; changes belong in their source inputs.

The browser hydrates only when the root's prerender marker, normalized route and build timestamp are valid and agree with the requested path. Otherwise it client-renders. The same initial timestamp is passed into the first server and browser renders so time-dependent Contact content agrees; current timezone information can then refresh in the browser. Browser APIs and current-time values introduced during rendering can therefore break more than local development even when the page looks correct there.

Dashboard shells contain no client or report data. The browser loads it from the protected API after activation. The generic `404.html` also uses the client-render path rather than attempting to hydrate another public page's markup.

### Route and metadata ownership

A route change can touch several contracts:

- [App.tsx](../../src/app/App.tsx) composes public routes, the private tracking boundary and the shared layout. [Dashboard routes](../../src/dashboard/routes.ts) and [development routes](../../src/dev/routes.ts) register their own lazy pages. [The route definitions](../../src/app/routes.ts) supply application paths and public aliases.
- `src/app/routeMetadata.json` supplies core public-page and business metadata. `routeMetadata.ts` adds article metadata from the manifest and derives offers and the Contact description from [session fees and durations](../../src/shared/enquiry/fees.ts). The invitation, enquiry options and public service pages share those facts. The application and the prerender script use the same composed metadata, exported by [entry-server.tsx](../../src/entry-server.tsx).
- `scripts/build/prerender-route-metadata.mjs` checks public rendering and generates a private shell for each path in `privateRoutePaths`, exported through `src/entry-server.tsx`. The build rejects an unsupported core metadata route.
- `vercel.json` owns HTTP redirects and clean-URL/trailing-slash behaviour. React redirects do not replace hosting redirects.
- Browser tests cover representative public journeys under `tests/browser/public-site/`; direct route tests check public constants against metadata.

This means adding a React route alone does not complete a public-route change. Check its first-response HTML, metadata, links, hosting behaviour and appropriate coverage. For article additions, follow [ARTICLES.md](../guidance/ARTICLES.md#implementing-and-publishing), which describes the manifest/template path through those concerns.

All currently published public content routes are indexable. Dashboard pages and Not Found use no-index metadata; development routes are absent from builds. Canonical origin selection lives in [route-metadata-origin.mjs](../../scripts/build/route-metadata-origin.mjs): an explicit `SITE_URL` wins, Production otherwise uses the canonical site origin, and a Vercel Preview otherwise uses `VERCEL_URL`. Local builds fall back to the canonical origin. A local canonical pointing to the public site does not prove the page is being served from Production.

The structured-data generator expresses the business/practitioner/services and relevant profile, article, collection, breadcrumb and crisis-support entities. Route `breadcrumbName` and optional `breadcrumbParent` values in route metadata build Home-rooted breadcrumb trails for Inclusion, its specialist pages and Crisis Support; articles keep their Articles trail. Business metadata and visible claims must agree. A private street address is not part of that public metadata. The Crisis Support check date also feeds structured data and its sitemap date; article publication/revision dates feed article metadata and sitemap entries.

Client navigation updates title, description and robots through `useDocumentMetadata`; canonical/social tags and JSON-LD are generated for the initial document and are not fully replaced by that hook. Direct navigation and in-app navigation are therefore distinct verification cases. The remaining metadata limitation is tracked as `DEBT-27`.

## Enquiries And Contact

The Contact form offers an appointment request, a free 15-minute consultation request, and a general enquiry. All collect name, email and message. Appointment/consultation paths require availability and timezone, and a consultation also requires a mobile number. [enquiry contract](../../src/shared/enquiry/contract.ts) owns option values and field limits shared by browser and server. [timeZones.ts](../../src/shared/enquiry/timeZones.ts) owns Australian timezone choices and conversions from Perth business hours. It shares [time-zone offsets and Australian abbreviations](../../src/shared/zonedTime.ts) with the client page.

The complete native form is prerendered with conditional fields explained in their labels. Both submission paths send the selected `contactPath`, which the server maps to enquiry and booking types. Without JavaScript the form submits URL-encoded data and receives a standalone HTML response. With JavaScript the form shows the relevant fields, submits JSON and locks the fields while sending. A successful HTTP response with `{ ok: true }` replaces the form with a focused confirmation. Otherwise the form keeps the visitor's entries and brings the error into view.

`POST /api/enquiry` checks request shape and cross-site signals, validates the fields, builds the email server-side, and calls Resend. It accepts JSON and native form posts, including the older `enquiryType` and `bookingType` fields. It rejects unsupported or oversized requests and overlong fields. Honeypot submissions receive a success response without email delivery. Visitors see a generic delivery failure. Delivery logs identify missing settings, the provider's HTTP status or a request failure. They omit provider response bodies and exception messages because both can contain enquiry details.

Delivery requires `RESEND_API_KEY` and `ENQUIRY_FROM_EMAIL`. `ENQUIRY_TO_EMAIL` overrides the shared public email destination; when absent, delivery falls back to `enquiryEmail` in `src/shared/enquiry/contact.ts`. Preview email is not automatically a sandbox: if a Preview deployment is configured with real delivery credentials and that recipient, submitting a real form can send real mail. Local browser tests intercept the request instead.

The application does not persist enquiry names, email addresses, mobile numbers, availability or message bodies in the analytics database. It sends those details in the email. Optional visit/page-view IDs connect a submission to analytics, where the server records controlled attempt/sent/failed events without the form contents. Those writes run as best-effort background work through Vercel `waitUntil`; their failure does not change the email result. A form can therefore succeed without a corresponding analytics entry, and `enquiry_sent` describes provider-accepted sending rather than confirmed mailbox delivery or a booked session.

### Morning briefing

[Vercel cron](../../vercel.json) targets 23:00 UTC daily, 7 am the following day in Perth. The [handler](../../api/morning-briefing.ts) requires Production and the [cron bearer secret](../../src/server/http/cron.ts). It sends through Resend only to `joel@vivecounselling.com.au`, independently of the public enquiry recipient. It retries a transient delivery failure once using the same message and [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) for that Perth date. The response contains only a success flag.

- The [day plan](../../src/server/briefing/dayPlan.ts) combines active client bookings and [personal appointments](../../src/server/zanda/endpoints/personalAppointments.ts) starting on the Perth date, in start order. The message includes start and end times, client display names, the client's own clock when their profile time zone differs from Perth, and personal titles. Free time of at least 30 minutes, the same threshold as Today, appears only when both calendars loaded; an all-day personal block does not hide it. The plan omits withdrawn bookings, locations (the practice is online), notes, identifiers and contact details. Names and titles reach the email provider and mailbox. They stay out of the subject, preview text, logs and analytics storage.
- Yesterday's website section uses Today's exclusion rules. The [morning reader](../../src/server/reporting/reader.ts) loads the previous 28 days' visits, paid visits and enquiries, the day's enquiry outcomes, and the Daily report's visits for the day with identified bots left out, as Daily shows them by default. "Usual" is the daily average of those 28 days; the chart shows the last 14. Each outcome shows its time, channel, arrival source, matched keyword and landing path, by occurrence date, without visit or browser IDs. A failed send is flagged in the subject and the enquiry list but never counted.
- The [traffic breakdown](../../src/server/briefing/traffic.ts) aggregates those visits by start date. It groups them by source, naming familiar referrers and combining all but the four largest referring sites as Other sites. It also groups paid visits by matched keyword. Each group shows visits, pages and active time per visit, and visits with a counted enquiry, so a visit with several enquiries counts once. It also lists page views with the visits that landed on each page, location by state or country, and device mix. Only these aggregates reach the email. It links to Today and that day's protected report.
- An unavailable calendar or report is labelled so the remaining data can still be sent. A failed profile lookup leaves the appointment time visible. A successful provider response does not verify inbox delivery. The [email](../../src/server/briefing/email.ts) uses table layout, inline styles and the site palette because email clients ignore stylesheets and custom properties.

## Articles And Publishing

Articles use two connected sources. `src/content/articles/manifest.ts` supplies lightweight publication metadata, slugs, ordering and article-derived route metadata. Each module under `src/content/articles/articleTemplates/` supplies a Markdown body and structured reference list. `articles.ts` pairs the manifest and templates with TypeScript coverage for the required slugs. Shared metadata consumers can use the manifest without importing article bodies into every public route.

`ArticleIndex` reads the lightweight manifest to list publications newest first without importing article bodies; `ArticlePage` resolves the slug and renders the common publication shell, Markdown and source ledger. A reference stores citation text, a DOI or stable URL, and an optional anchor ID for linking from the body. APA 7 formatting and bibliographic verification are editorial responsibilities, not an automated compliance layer. Unknown article slugs resolve to Not Found. Public media lives under `public/`; there is no article-media upload service.

Every registered article is published and indexable in a deployed build. A future `publishedAt` date does not schedule or hide an article, and there is no draft/sample switch. Adding an article requires its manifest entry and matching template registration; the build then derives its route HTML and sitemap/metadata entries. Local editor saves change source in the working tree, so they still need the normal build and release process. The editor does not create articles, change publication metadata, or publish directly.

Use [ARTICLES.md](../guidance/ARTICLES.md#implementing-and-publishing) for the exact schema, reference conventions and publishing checks. This workflow currently has no CMS, author login or database-backed content store.

## Analytics And Data Meaning

### Collection and persistence

First-party analytics supplies the private dashboard through Neon/Postgres. It records anonymous browser IDs, visits, page views, visible active time and allowlisted events. [GA4 and Clarity](../../src/tracking/third-party) run separately from [first-party collection](../../src/tracking/visits). Each pipeline requires its own enable flag and allowed host.

A browser ID rotates after 12 months and is not a person or client account. Visit state lives in session storage; an external arrival, changed ad attribution or more than 30 minutes of inactivity starts a new visit. Clearing storage or changing browsers changes identity. The database schema and persistence owners are linked in the [implementation map](#find-the-relevant-implementation).

Page loads, tracked pathname changes and restored documents receive page views; query-only and hash-only changes do not. The [Fees navigation distinction](#public-website) still applies. Writes are best-effort, with stable IDs to avoid duplicate retries and cumulative active-time updates. Active time measures visibility, not attention. Missing observations mean the dashboard is not a complete enquiry register.

[Section visibility](../../src/tracking/visits/sectionVisibility.ts) records a first-party `section_visible` event once per marked item per page view when at least half of the item stays in the viewport for a second with the document visible. Home, Working with Joel, Contact (including Fees navigation) and the shared contact invitation mark selected headings, links, fees and contact controls. Only a fixed section identifier accompanies the page reference. The signal cannot establish attention, reading or motivation. Missing events, including those on older visits, do not establish that a section was skipped.

Visits retain arrival/referrer and ad attribution. A matched keyword comes from an ad URL parameter, not the visitor's search query. Diagnostics include bounded User-Agent/device information and coarse location: Australian state/territory or overseas country. Raw IPs and precise location are not stored. Bot detection and optional network lookups provide best-effort classification without blocking visitors; [bot.ts](../../src/server/visits/bot.ts) and [bot-network.ts](../../src/server/visits/bot-network.ts) own those details.

### Reporting semantics

This is a single-owner reporting tool maintained by one developer. Keep its implementation and documentation proportionate to the functions listed under [the private dashboard](#private-dashboard). The reporting queries and dashboard share the enquiry definition in [reports.ts](../../src/shared/reporting/reports.ts). [enquiryOutcomes.ts](../../src/dashboard/analytics/visits/enquiryOutcomes.ts) identifies enquiry channels and failed sends for both reports.

- [monthlyEnquiries.ts](../../src/dashboard/analytics/reports/monthlyEnquiries.ts) derives monthly rows and channel counts independently of row visibility.
- [visitorJourney.ts](../../src/dashboard/analytics/journey/visitorJourney.ts) orders visits, outcomes and page views and derives enquiry paths. [VisitorJourneyPage.tsx](../../src/dashboard/analytics/journey/VisitorJourneyPage.tsx) uses [useJourneyExclusions.ts](../../src/dashboard/analytics/journey/useJourneyExclusions.ts) for both exclusion controls. Each successful save refreshes the report in place so open visits and scroll position survive.

- **Enquiries:** successful form sends, email-link clicks and Contact-page phone-link clicks. Social clicks, consult CTA clicks, unfinished forms and failed sends do not count. Failed sends remain visible for diagnosis. A contact-link click is an enquiry signal, not proof of a completed call or email; a form send means provider acceptance.
- **Individual enquiry exclusions:** Open an enquiry's journey to exclude or restore it, either from the selected enquiry's path card or beside Request details in each visit. When a visit contains several enquiries, the visit buttons match their numbered timeline entries. Show excluded reveals excluded rows in the monthly list. The toggle at the top of the journey applies to the whole visitor.
- **Visitor journeys:** A journey lists one browser ID's retained visits oldest first, bots included. The lifeline labels the time between one visit ending and the next starting. An enquiry's path counts pages viewed up to the enquiry. Its paid history lists paid or repeat paid visits that started before it, explaining but not reproducing the monthly attribution, which also applies month and bot filters. With no requested event, the journey selects a counted enquiry in the focused visit, then elsewhere.
- [**Path to contact**](../../src/dashboard/analytics/journey/contactPath.ts) follows every page up to the first counted enquiry, or the full retained journey when there is none. It groups pages by visit, highlights pages viewed on separate visits and attaches visible sections and actions by page-view ID. Unlinked actions stay at visit level. The summary distinguishes the last recorded page, form starts without a recorded send, link clicks and form sends. Excluded actions remain labelled. The adjacent reading totals cover the full history, including activity after an enquiry.
- [**Excluded**](../../src/dashboard/analytics/reports/ExcludedPage.tsx) loads one list at a time, newest exclusion first. The Enquiries view covers all retained individual exclusions, including those for visitors who are also excluded. Excluding a visitor alone adds no enquiry rows. Opening a row highlights the event in its journey and returning preserves the selected list. Restoring the enquiry leaves a separate visitor exclusion in place.
- **Reporting effects:** Enquiry exclusions are persisted by event ID in `analytics_excluded_enquiries`, independently of visitor exclusions. Monthly counts, paid enquiry attribution/rates/cost estimates and keyword/referrer enquiry visits omit excluded events even when their rows are shown. The daily visit badge shows “Enquiry excluded” when all enquiries on that visit are excluded. A counted enquiry on the same visit takes priority. Other enquiries from the same visitor, paid visit counts, page views and active time remain unchanged. Raw events remain in visit journeys with an exclusion label. [enquiry-exclusions.ts](../../src/server/reporting/enquiry-exclusions.ts) owns the mutation. Failed sends and non-enquiry events cannot be excluded through it.
- **Paid and repeat paid:** Reporting derives `repeat_paid` for later visits with the same non-null GCLID and exactly matching ad code, network code, matched keyword and match type; null ad fields match nulls. [paid-attribution.ts](../../src/server/reporting/paid-attribution.ts) selects the earliest retained matching visit by start time, then visit ID, across browser IDs and before date, visitor, bot or exclusion filters. Filters never promote a repeat to a new paid visit. Visits without a GCLID remain separate. Raw visit records and the database view's arrival classification stay unchanged; no migration or backfill is needed. This is an attribution estimate, not a verified Google Ads click count.
- **Events and visits:** Monthly Enquiries counts each enquiry event in its occurrence month. Its paid-history count includes each enquiry event after a paid or repeat paid visit by the same retained browser, including visits from earlier months. Paid and repeat paid totals separately count visits started in the selected month. The enquiry rate counts distinct original paid visits started that month and credited with an enquiry event that month: each enquiry uses the latest preceding paid history by that browser, with repeats mapped to their original paid visit. Referrers and Keywords count each visit with an enquiry once, even when it contains several enquiry events or channels.
- **Cost estimate:** Monthly Enquiries estimates average cost per enquiry as the selected month's original paid visits multiplied by the assumed cost per paid visit, divided by that month's enquiries with paid history. Repeat paid visits add no estimated cost. The assumption starts at AUD $3.10 and can be typed directly or adjusted in one-cent steps down to zero using the arrow buttons or the Up and Down keys. Typed amounts accept up to two decimal places and apply on Enter or leaving the field; Escape cancels, and empty or invalid entries restore the last applied amount. Adjustments live in the page URL as `cpc`, so they remain while changing months or filters, refreshing or reloading, and returning from an enquiry journey; opening Enquiries from the report navigation resets them. They are not stored elsewhere. The result shows `N/A` when there are no enquiries with paid history.
- **Dates:** reports use Australia/Perth. Daily, Pages, Referrers and Keywords select visits by start date and include their retained activity, which may extend beyond the selected period. Date ranges are inclusive and limited to 366 days.
- **Grouping:** Referrers groups arrival hosts, separating Google paid/repeat paid/organic traffic and retaining Internal and No referrer groups. Keywords includes paid and repeat paid visits, shows their counts separately and keeps both categories' journeys and enquiries in activity totals and coverage. Source owns exact grouping and query rules.
- **Filters:** identified bots are hidden by default; unclassified visits remain. Visitor journeys always show every retained visit with bots marked, so the bot toggle is hidden there. Visitor exclusions hide past and future activity from ordinary reports without deleting it; retained history can still be opened and exclusions restored.
- **Returning visitors:** a later retained visit by the same browser ID, not evidence of a returning client.
- [**Today summary**](../../src/dashboard/overview/OverviewWebsite.tsx) `?report=overview` takes no other parameter and returns 56 Perth days ending today with visits, paid visits and enquiries, plus the period's enquiry outcomes newest first, failed sends included. Visits count on their start date and enquiries on their own date. Identified bots, excluded visitors and excluded enquiries are always left out, and paid visits exclude repeat paid visits. Today compares the latest 28 days, including today so far, with the 28 before. A failed form send stays on Today for 14 days unless the same browser later records a counted enquiry. Below the trend, Today loads the Daily report for the current Perth date and leaves out identified bots, as Daily does by default. It totals visits, paid visits, returning visits, page views, active time and counted enquiries, lists the most-viewed pages and shows the five latest visits with their furthest contact step; each opens its journey. On a day with a failed form send, a flag above the totals lists each failure's time, linked to its journey; failures are not part of the totals.

### Privacy and retention

First-party tracking, GA4 and Clarity skip `/dashboard` and all its descendants. The retired `/analytics` pages have no redirects, but tracking still skips those paths because earlier URLs can contain booking or visitor IDs. A public-to-private transition forces a fresh document if third-party analytics has loaded, so those scripts cannot observe dashboard content. The dashboard and its API are protected at the [Vercel middleware boundary](#environment-boundaries).

Enquiry contents are sent by email and are not stored in analytics. Events contain only allowlisted properties, and the Contact form is masked from Clarity. Retained referrers, ad identifiers and diagnostics remain private operational data.

Production removes visits older than 12 months, their page views/events, and unused visitor exclusion markers through the protected retention job. Enquiry exclusion markers cascade when their event is deleted. Preview has no scheduled cleanup. [database/README.md](../../database/README.md) and `vercel.json` own the procedure and schedule.

### GA4 and Clarity

`SiteAnalytics.tsx` loads configured providers on allowed public hosts. GA4 uses app-managed page views and controlled interaction events; its totals need not match first-party reporting. Clarity supplies behavioural recording with form masking. There is no first-party cookie banner or local Clarity Consent API flow, and Vercel Web Analytics is not installed.

## Runtime, Configuration And Deployment

### Environment boundaries

| Environment | What runs and where data goes |
| --- | --- |
| Local Vite development | UI with hot reload and development tools. No Vercel API/middleware/cron emulation and no configured local database. Use direct or mocked tests for those boundaries. |
| Local Vite preview | Built static output without development routes. Useful for first-response/browser checks; API calls still need interception or a separately provided runtime. It is not the Vercel Preview environment. |
| Vercel Preview | Non-production Git deployments with platform functions and middleware, separate Preview credentials and a separate Neon database. Working branches allow isolated review; `staging` is the combined release candidate. |
| Vercel Production | `master` deployment, public canonical domain, Production secrets/database and the scheduled retention and morning email jobs. |

The canonical public origin is `https://vivecounselling.com.au`, with `www` redirected to the apex. The Git/release procedure lives in [AGENTS.md](../../AGENTS.md); inspect the target deployment/commit when verifying remote behaviour rather than equating the current branch with Production.

Vercel middleware protects `/dashboard` and `/api/analytics` (including descendants) with HTTP Basic Authentication. Missing credentials fail closed. Private responses use no-store/no-index headers. Authentication is enforced at this platform boundary, not independently inside every reporting handler or React component; direct handler tests and a local Vite page do not exercise it.

`vercel.json` also owns redirects, BotID proxy rewrites, the cron schedule, and serverless packaging. Its `api/**/*.ts` rule includes `src/**` so server-domain imports reach deployed functions. Local UI checks do not verify those platform behaviours.

### HTTP interfaces

| Endpoint | Access and responsibility |
| --- | --- |
| `POST /api/enquiry` | Public enquiry delivery; accepts JSON or native URL-encoded form data and returns the corresponding JSON/HTML response. |
| `POST /api/visit` | Public, write-only visit/page-view collection; validates observation IDs and attribution, adds server diagnostics and best-effort bot classification. |
| `POST /api/page-engagement` | Public, write-only cumulative active-time update for the supplied visitor/visit/page-view relationship. |
| `POST /api/visit-event` | Public, write-only allowlisted client actions. Server-authored enquiry outcomes use the repository from the enquiry handler instead. |
| `GET /api/analytics` | Protected daily, monthly, visitor, date-range, Today and Practice reports. Returns a typed report in a `data` envelope. |
| `GET /api/analytics/appointments` | Protected Zanda reads for the schedule, practice review, practice report, billing and client pages. Responses are private and uncached by the browser. |
| `PATCH /api/analytics/appointments` | Protected same-origin request to set one reviewed client’s Zanda status to **On Hold** or **Closed**. |
| `GET`, `PUT /api/analytics/exclusions` | Protected listing and mutation of visitor exclusion markers. |
| `GET`, `PUT /api/analytics/enquiry-exclusions` | Protected listing of individually excluded enquiry summaries and idempotent exclusion or restoration of one qualifying event using `{ eventId, excluded }`. Report events expose `isEnquiryExcluded` for review. |
| `GET /api/morning-briefing` | Production cron with bearer authentication. An authorised request sends the [morning briefing](#morning-briefing). |
| `GET /api/visit-retention` | Bearer-secret-protected deletion of expired analytics data. This GET has a destructive effect; it is not a read-only health check. |

The public collection endpoints validate bounded payloads, reject explicit cross-site signals and return generic errors; successful collection writes return no report data. Their browser IDs and relationship checks support data consistency, not authenticated visitor accounts. The local article-editor endpoint is separate from these deployed APIs and exists only in the Vite plugin described above.

[Today](../../src/dashboard/overview/OverviewPage.tsx) reads `GET /api/analytics/appointments` through the protected API. The local Vite plugin serves the same handler only to same-origin loopback requests. The [agenda](../../src/server/zanda/services/agenda.ts) covers today through the same weekday next week in Perth. It excludes inactive, cancelled, late-cancelled and rescheduled bookings. A one-day lookback includes client sessions crossing midnight into the first day. The response includes location and each linked profile’s display name, client type and time zone. Missing names leave the booking visible. The agenda shows Perth times and adds local session times for clients in other time zones.

Today also requests `?personal=1` for active personal titles and times. [Schedule](../../src/dashboard/overview/SchedulePage.tsx) adds a validated `week=YYYY-MM-DD` to each of these two independent requests for a seven-day range. The personal calendar looks back seven days for blocks still in progress. [Day calculations](../../src/dashboard/overview/overviewSchedule.ts) clip overnight bookings to each Perth day, mark overlaps, count overlapping time once and show gaps of at least 30 minutes only when both calendars are available. Personal blocks have no client link or attendance status and stay out of client totals and the next session.

The practice does not use booking confirmation, so Today and client pages show [no attendance status](../../src/dashboard/practice/sessionTime.ts) for a booking awaiting an outcome until it ends, then show **No outcome**. The clock updates locally. Refresh reloads every Today source, as does a change of Perth date. Each source loads and fails independently. Locally the website panel has no database, and Preview has no Zanda key.

Today separately requests `GET /api/analytics/appointments?outstanding=1`. The server checks up to five pages of active unpaid invoices against the same past-session rules as Billing. It returns the balance in cents, unpaid and overdue counts and an incomplete flag for remaining pages, invalid due dates or unverified records. The card previews the latest unpaid invoices with no recorded email and links to that exact subset in Billing. Eligible invoice numbers open the Zanda editor.

Today requests `GET /api/analytics/appointments?review=1` for the [session checks](../plans/ZANDA-API-CONNECTIVITY.md#practice-review) covering ended client appointments since 28 days ago. It separately uses `?continuity=overview` for the same six-week caseload figures, follow-up priorities and exclusions as Clients. This skips profile reads for booked clients and omits the booked roster and status confirmations.

[Session tasks](../../src/dashboard/overview/TasksPage.tsx) puts older work first and highlights sessions nearing the end of the review period. Today previews recent work and prompts for a refresh if a session ends after the last check. [Issue links](../../src/dashboard/overview/SessionTask.tsx) open the relevant client view or Zanda. A clinical note link uses the profile’s `clientNumber` and, for a unique matching draft, the `noteNumber`. Ambiguous drafts open the notes list. Missing staff numbers fall back to the client page.

Failed or pending checks, missing note reads and partial invoice results remain visible independently. Unverified sessions link to the relevant day in Schedule. The [shared list controls](../../src/dashboard/practice/WorkQueue.tsx) keep filters linkable and search text local on Session tasks, Clients and Billing.

**Reports → Summary** compares the last 28 complete Perth days with the preceding 28. The [date selection](../../src/shared/practicePeriod.ts) accepts `start` and `end` for 1–92 complete days. The practice and website panels use the same dates and can load independently.

- `GET /api/analytics/appointments?practice=1&start=…&end=…` returns [aggregates](../../src/shared/zanda/practiceReport.ts) only. The [report service](../../src/server/zanda/services/practiceReport.ts) groups completed client sessions of at least 30 minutes by invoice item, falling back to client type. Session fees follow the appointment date. Paid to date and owing reflect the current state of those invoices. Payments received follow the receipt date across the practice. See [calculation and coverage rules](../plans/ZANDA-API-CONNECTIVITY.md#practice-report).
- `GET /api/analytics?report=practice&start=…&end=…` uses the [website activity query](../../src/server/reporting/queries.ts) once per period. It counts distinct browser IDs over each entire period, using Today's visit dates, enquiry dates and exclusions. Website enquiries are form sends and contact clicks. The page omits comparisons outside the retention window. No browser IDs are joined to client records.

**Reports** loads each view on demand and keeps results in page memory. The [date controls](../../src/dashboard/practice/report/ReportPeriod.tsx) use `start` and `end` for Summary and shared `from` and `to` months for Retention and History, defaulting to 12 months through yesterday. [Report links](../../src/dashboard/practice/report/reportNavigation.ts) retain chart selections and open a month in another report. Summary separates the effect of session count from the change in average invoiced fee when both periods are fully invoiced. Clients and Reports identify starts by the Initial Appointment flag on completed sessions. See [continuity calculations](../plans/ZANDA-API-CONNECTIVITY.md#client-continuity) for windows and exclusions.

- [Clients](../../src/dashboard/practice/clients/ClientRoster.tsx) uses `?continuity=current`. Follow-up rows appear on completion and gain priority after three Perth days. Booked clients follow in order of their next appointment. The list filters by priority, booking, interrupted visits and new clients. Only verified eligible clients appear in follow-up. Coverage counts recent attendees independently of follow-up eligibility. Unverified appointments appear separately with dates and links. The page reloads on a change of Perth day.
- [Set status](../../src/dashboard/practice/clients/FollowUpStatus.tsx) asks the owner to confirm a [Zanda profile change](../plans/ZANDA-API-CONNECTIVITY.md#follow-up-status). **On Hold** and **Closed** exclude the client from the follow-up lists on Clients and Today. Attendance, booking coverage, historical figures, billing and session tasks are independent of this setting.
- [History](../../src/server/zanda/services/continuityHistory.ts) uses `?continuity=history&start=…&end=…` for up to 12 calendar months. It combines appointments and verified invoice charges into [aggregate figures](../../src/shared/zanda/continuityHistory.ts) and follows flagged starts for up to a year. Opening active clients plus those joining less those becoming inactive reconciles to the closing active count.
- [Retention](../../src/server/zanda/services/continuity.ts) uses `?continuity=retention&start=…&end=…`. The [tab](../../src/dashboard/practice/report/Retention.tsx) switches between 28, 90 (default) and 180 days after each profile’s first flagged completion in those months. One [aggregate response](../../src/shared/zanda/continuity.ts) covers reach by start month, waits between visits, returns after missed visits and recent starts with a six-week booking check. Only complete observation windows contribute to rates. Profile status affects the Clients follow-up queue only. The second-visit checkpoints within a window follow the same clients at each deadline.

The [Zanda endpoints](../../src/server/zanda/endpoints/index.ts) own typed requests, raw response validation, normalisation and cache policy for each resource. The [transport](../../src/server/zanda/transport.ts) checks [response envelopes](../../src/server/zanda/models.ts) before the [server cache](../../src/server/zanda/cache.ts) can retain raw JSON. Each client keeps eligible responses in memory for up to two minutes, including profile alerts, contact details, booking notes and invoice data. Client files always verify booking membership live before using eligible cached profiles, appointment lists and invoices. Note listings, note details and the manual connection check always bypass the cache. Dashboard responses remain `private, no-store` and the integration bypasses Neon.

**Refresh** requests fresh records for the current view, including linked reads. The [request policy](../plans/ZANDA-API-CONNECTIVITY.md#request-caching-and-limits) limits calls and honours Zanda's cooldown across requests handled by the same client. Separate server instances have independent caches and counters.

**Billing** opens from Today or the main navigation. The [practice-wide scan](../../src/server/zanda/services/billing.ts) uses `GET /api/analytics/appointments?billing=1` to check active invoices linked to past sessions. No recorded email qualifies even when paid. Unpaid includes any positive balance, including part payments and invoices due later. Today’s unpaid, unsent and overdue links open the corresponding [Billing filter](../../src/dashboard/practice/billing/invoiceFilters.ts). Unpaid and Overdue default to the oldest session first. The owner can sort by date, deadline or balance and search by client, payer or invoice number. Invalid deadlines keep the balance but make overdue checks incomplete. Overdue requires a positive balance and a due date before today in Perth. The [dashboard](../../src/dashboard/practice/billing/useBillingStatus.ts) counts each invoice number once and marks totals incomplete during loading or when records cannot be verified. It keeps results and pagination in memory. Each numeric invoice number links to Zanda’s staff editor at `/Invoice/Edit/{invoiceNumber}` in a new tab. The page neither emails invoices nor changes payment records.

Opening a client page requests `GET /api/analytics/appointments?id=…` for the single positive numeric booking ID in its `session` parameter. This lookup reads an active appointment independently of the agenda. The server follows the client and invoice IDs attached to that booking. The header shows scheduling and reminder details, client contact details, pronouns, profile alerts, age at the session and local session times. The **Time zone** field in Profile shows the abbreviation and difference from Perth at the start of the selected booking. The server calculates each invoice balance in cents from charges less payments. The page calculates overdue labels against the Perth date.

On the client page, [Billing and the account summary](../../src/dashboard/practice/client/clientAccount.ts) include linked invoices once the session’s scheduled end time has passed. An invoice without a booking counts if it was issued before today in Perth. The due date determines only whether an unpaid invoice is overdue. If a session or issue date needed for this check is unavailable, the page withholds the unpaid balance.

The [client file](../../src/server/zanda/services/clientFile.ts) then requests `GET /api/analytics/appointments?id=…&client=…` for the booking's client. The practice runs no group or multi-client sessions, so the page uses the first client on the booking. The server verifies membership against the current booking, then reads the client's profile, every active booking, the listing of every clinical and admin note, and all active invoices for this client. The profile adds the full and preferred names, date of birth, gender identity, occupation, address, phone numbers, classifications, insurers, marketing source and the practice's custom profile fields. The server omits the **Confidentiality Discussed** field from profile and note responses, including the spelling **Confidentiallity Discussed**. Before a session the page leads with a [catch-up](../../src/dashboard/practice/client/CatchUp.tsx) covering the last completed session, the next booking and money owed. Once the booking has ended it shows that session's outcome, note and invoice instead.

The [note reader](../../src/dashboard/practice/client/ClientNotes.tsx) filters by title, author, date, type, draft or booking. The server opens the booking’s newest linked completed clinical note, then a linked draft, then the latest dated clinical note through the booking day. Other notes load one at a time through `GET …?id=…&client=…&note=…`, which rechecks membership and that the note belongs to the client.

All client sections render Zanda text as plain text. The [notes endpoint](../../src/server/zanda/endpoints/notes.ts) keeps section and field labels separate from the text and preserves internal line breaks. Within each field, the [note formatter](../../src/dashboard/practice/client/noteText.ts) recognises short, standalone title-case lines as internal headings. It never splits text within a line. Notes with detected headings open in **Formatted** view. The note header shows the current view and switches between **Formatted** and **Original** without another request. Attachments and drawings stay out of the response. The practice uses neither forms nor referrals, so neither is read.

The [session history](../../src/dashboard/practice/client/SessionHistory.tsx) shows totals, attendance, the usual gap and an outcome strip. Attendance and numbering count sessions of at least 30 minutes. Shorter bookings are still listed. Each booking shows the invoice number, full amount charged and payment status for each verified invoice. Part payments also show the amount still owing. Numeric invoice numbers open the Zanda editor. Only the clock updates automatically. Refresh reloads the booking and the client file.

The server checks the selected appointment ID before loading linked records. The [shared request contract](../../src/shared/zanda/api.ts) owns query parsing and URL construction. The [client contract](../../src/shared/zanda/client.ts) verifies the selected IDs and response shapes for the file and note reader. The [appointment contract](../../src/shared/zanda/appointments.ts) checks the response shape, times and booking ID before display. It shares [invoice validation](../../src/shared/zanda/billing.ts) with Billing, including the balance calculation in cents. If the list or booking request fails, the page explains the [failure category](../plans/ZANDA-API-CONNECTIVITY.md#failure-and-privacy-contract). If an individual profile or invoice fails, the booking stays visible with that entry marked unavailable. An access refusal or rate limit stops further batches of both profiles and invoices for that request.

### Configuration ownership

Use the intended environment's configuration; do not place actual secret values in documentation. The relevant names are:

| Configuration | Role |
| --- | --- |
| `RESEND_API_KEY`, `ENQUIRY_FROM_EMAIL`, `ENQUIRY_TO_EMAIL` | Enquiries and the morning briefing share the sending key and sender. The recipient setting and fallback apply only to enquiries. |
| `ZANDA_API_KEY` | Server-only credential for Today, billing, client pages, the morning briefing and the [manual check](#manual-zanda-connection-check). Local Vite reads `.env.development.local`. Production needs its own server configuration. Without a key, only Zanda features are unavailable. Never use a `VITE_` prefix. |
| `DATABASE_URL` | Server-only Neon connection used by collection, reporting, exclusions and retention. Never expose it through a `VITE_` variable or browser import. |
| `ANALYTICS_USERNAME`, `ANALYTICS_PASSWORD` | Environment-specific Basic Authentication for the dashboard and its API. |
| `CRON_SECRET` | Server-side authorisation for retention and morning briefing jobs. |
| `VITE_VISIT_ANALYTICS_ENABLED`, `VITE_VISIT_ANALYTICS_ALLOWED_HOSTS` | Build-time first-party collection switch and extra allowed hosts. |
| `VITE_VISIT_BOT_DETECTION_ENABLED` | BotID switch consumed by both browser initialization and the server check; defaults on unless set to `false`. Server-side User-Agent identification remains available. |
| `VITE_ANALYTICS_ENABLED`, `VITE_ANALYTICS_ALLOWED_HOSTS`, `VITE_GA_MEASUREMENT_ID`, `VITE_CLARITY_PROJECT_ID` | Build-time third-party analytics switch, extra hosts and public provider IDs. |
| `SITE_URL`, Vercel-provided URL/environment values | Generated canonical origin and relevant server request-origin checks. |

Both browser allowlists include the canonical apex and `www` by default. Extra hosts are configured separately for each pipeline; the Preview setup permits Vercel preview hostnames for first-party collection against the Preview database. Do not assume a Preview build has the same collection settings as Production. Client `VITE_` settings are consumed during the build, so changing them requires rebuilt assets.

`.env*` files and `.vercel/` are ignored. The database procedure uses `.env.preview.local` and `.env.production.local` explicitly; Development receives neither database. The build's analytics preflight validates provider-ID formats, not successful Resend delivery, database schema readiness or deployed authentication.

### Manual Zanda connection check

The [Node script](../../scripts/qa/check-zanda.mjs) calls the [Zanda client](../../src/server/zanda/client.ts). It makes one authenticated GET to the Australian locations endpoint, requests at most one practice location, validates the response and discards the data. It never follows redirects or pagination and stops after five seconds. A valid empty page counts as success.

The key has wider permissions than this check. Keep it out of browser code, Vite variables, logs and command arguments. No client records are requested, and no Zanda data is stored or sent through the enquiry or analytics systems. The [test guide](../../tests/README.md#manual-zanda-check) covers execution and the [architecture](../plans/ZANDA-API-CONNECTIVITY.md) explains the failure categories and boundaries for future features.

### Database changes and verification

Follow [database/README.md](../../database/README.md) for environment selection and migration commands. Migrations run in filename order and are recorded with checksums in `visit_schema_migrations`; edited applied migrations are rejected. Add a new forward migration for a schema change. `npm run build` and a Git-triggered deployment do not apply migrations.

Establish schema readiness before deploying code that depends on a migration. The Preview database is shared by non-production deployments, so changes must remain compatible with other active Preview code. Use Preview for database verification; never Production. [ANALYTICS.md](../guidance/ANALYTICS.md) owns dashboard verification and Preview authorization.

The repository contains ordered migrations through [0014](../../database/migrations/0014_add_section_visibility.sql), which permits section visibility events. Confirm the migration state of each target environment before release. [Database setup](../../database/README.md) records earlier migration history.

## Working Locally And Verifying Changes

Use the checked-in npm lockfile (`npm ci` when installing dependencies). Node and npm versions are not pinned by the repository; direct Node tests import TypeScript source, so the runtime must support those imports. The executable commands in [package.json](../../package.json) are authoritative. On Windows PowerShell, use `npm.cmd` for the same commands if execution policy blocks the `npm.ps1` launcher; no policy change is needed.

Use the [test guide](../../tests/README.md) for test design, command coverage, prerequisites, and execution limits. [Repository verification policy](../guidance/VERIFICATION.md#choose-checks) determines which checks are warranted; [private dashboard policy](../guidance/ANALYTICS.md) covers dashboard inspection and Preview authorization.

| Command | Local runtime |
| --- | --- |
| `npm run dev` | Vite development UI, including development routes, the article editor and the local appointments handler. |
| `npm run build` | App/API typecheck, client/server bundles, and generated-route checks; no live database or email verification. |
| `npm run preview` | Serve the most recent built output; it does not build first or run Vercel services. |

For ad-hoc browser inspection in the Codex IDE, follow [visual verification](../guidance/VERIFICATION.md).

Known implementation limits worth accounting for during related work:

- Public write endpoints validate requests but have no configured platform rate limit (`DEBT-23` and related analytics pressure); successful validation is not comprehensive abuse protection.
- Visit/event timelines have no persisted cross-document causal order, and private reports are not paginated (`DEBT-39`, `DEBT-40`).
- Runtime canonical/social metadata does not fully follow client navigation (`DEBT-27`).
- Shared navigation and route-focus accessibility remain incomplete; automated axe checks are not a conformance claim (`DEBT-29`, `DEBT-30`).
- Node/package-manager versions and direct JavaScript/script type coverage remain incomplete (`DEBT-16`, `DEBT-9`).

Use [DEBT.md](../memory/DEBT.md) for the current evidence and next actions when a limitation is relevant. This list does not select additional work. Functional absences such as booking/payment services, public accounts, a deployed CMS, scheduling and article drafts are current system boundaries, not a backlog of implied features.

## Maintaining This Guide

Update the section that owns a capability, significant behaviour, data flow, runtime boundary, source responsibility or verification method when that understanding changes. Explain the resulting system and the connections an incoming agent needs. Replace superseded explanations instead of appending a change narrative.

Ordinary wording, visual composition, control placement, CSS values and implementation minutiae belong in their source or domain documentation unless they change system understanding. Keep exact field lists, code APIs, publishing procedures and test cases with their authoritative owners and link to them. Record history in the task log, unresolved work in the appropriate tracker, and public-writing direction in its owner documents.

Keep enough detail to make consequential behaviour clear; length is not a target. Date any retained remote-state observation and distinguish it from facts verified in source. Recheck affected links and commands when their owners move. A useful entry helps the next agent orient itself or avoid a mistaken assumption without requiring a second parallel specification of the implementation.
