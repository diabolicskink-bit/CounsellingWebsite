# Project Debt Tracker

This is the living index for technical, security, routing, API, testing, deployment, design-system, and maintainability pressure that future AI coding sessions should keep visible. It tracks project health work, not new public-site scope.

Use stable IDs when discussing or working on these items, such as `DEBT-1`. Do not renumber existing items. When an item is resolved or superseded, move it to [the project debt archive](archive/DEBT-ARCHIVE.md), keep its ID intact, and condense it to a short functional summary instead of preserving the active-item field list.

## Tracker Metadata

- `Next ID`: `DEBT-49`

## How To Maintain This Tracker

- Add an item when project debt is important enough that future sessions should remember it across tasks.
- Update an item when related work changes its risk, priority, size, preferred direction, next action, status, or completion signal.
- When planning a `DEBT-*` implementation, first assess whether the item is too broad for one safe, behavior-preserving change. If it is, propose a split into smaller `DEBT-*` items instead of forcing one large implementation plan.
- If a split is accepted, preserve stable IDs by creating new `DEBT-*` items and either narrowing the original item or marking it `Superseded` with links to the replacement items.
- Split a broad item into smaller `DEBT-*` items when investigation finds a concrete, separately actionable slice. Link the parent and child items through `Notes` rather than forcing all detail into one broad card. Overlap is acceptable when it makes future work easier to find.
- Use `Related Items` for nearby `DEBT-*` or `SITE-*` items, with one short sentence explaining the relationship. Relationships may be parent/child, sibling slices, overlapping risk areas, or items that can affect each other.
- Use `Dependencies` only when another `DEBT-*` item must be resolved, narrowed, or explicitly decided before this item can be completed safely. Do not copy loose related items into dependencies. Use `None` when no prerequisite is known.
- Use `Notes` as living tracker memory for item-specific context, including implementation considerations, extra guidance, additional thoughts, reminders, unresolved questions, risks, discoveries, and future-session hints.
- Notes may be bullets, paragraphs, or mixed, and may be edited, merged, expanded, rewritten, or pruned over time.
- If new information changes a canonical field such as priority, size, preferred direction, next action, or completion signal, update that field as well.
- Mark an item `Active` when current work is directly addressing it.
- Mark an item `Resolved` only when the tracked pressure is actually removed.
- Mark an item `Superseded` when another `DEBT-*` item or implemented direction replaces it.
- Before moving an item to the external archive, transfer any remaining concrete work into an open linked `DEBT-*` item.
- When moving an item to the external archive, keep only the `DEBT-*` heading and a few sentences that explain what actually changed, why the old item matters historically, and any follow-on context future sessions should know. Do not keep active-item fields such as priority, size, status, next action, resolution path, or links unless a detail is essential to understanding the archived change.
- Keep active items ordered by priority first, then ID.
- Keep this tracker compact. Link to deeper plans, docs, reports, or code areas instead of copying long analysis here.
- Do not treat this tracker as permission to implement a fix. It is memory and triage.

## Priority, Size, And Status

Priorities:

- `P0`: Urgent blocking risk.
- `P1`: High-value or release-trust issue.
- `P2`: Important maintainability or safety improvement.
- `P3`: Watchlist.

Sizes estimate the likely full resolution effort and blast radius for the tracked item, not just the next action. If an `XL` or `XXL` item is selected for implementation, first look for a smaller behavior-preserving slice or split.

Sizes:

- `XS`: Tiny doc, test, or one-call-site cleanup.
- `S`: Narrow change in one small area.
- `M`: Focused slice across a few files or tests.
- `L`: Multi-boundary change that needs careful planning.
- `XL`: Large effort that should usually be split.
- `XXL`: Roadmap-scale pressure that must be split before implementation.

Statuses:

- `Open`: Known, not currently being addressed.
- `Active`: Current work is directly addressing it.
- `Resolved`: The pressure has been removed.
- `Superseded`: Replaced by another tracked item or direction.

## Resolution Guardrails

- Preserve current visitor-facing behaviour unless a future task explicitly requests a behaviour change.
- Keep public copy, routes, layout, visual design, SEO, analytics, and form-flow behaviour unchanged unless the selected debt item directly requires that surface.
- Keep design-system scope and project scope separate. Design-system changes update the item's `@item` comment in `src/design-system/`; public-site capability changes update `docs/reference/SYSTEM.md`.
- Prefer small vertical fixes with focused verification over broad mechanical rewrites.
- Split broad items into smaller linked `DEBT-*` cards when implementation risk, ambiguity, or ownership boundaries become clearer.
- Keep server-owned validation, security, email delivery, public error handling, and deployment configuration explicit when touching API or build/deploy debt.
- Keep docs and tracker updates factual. Trackers record memory and triage; they do not authorize implementation by themselves.
- Do not use a debt item as permission to add new public-site scope, redesign the site, introduce new infrastructure, or expand design-system capabilities beyond the selected fix.

## Active Items

Each active item should include enough direction that a future session can choose a small, behavior-preserving slice without rediscovering the whole problem. `Priority Rationale` explains the rating, `Resolution Path` describes the likely sequence, `Resolved When` describes the signal for moving the item to the archive, `Related Items` records nearby tracker context, `Dependencies` records prerequisite `DEBT-*` work, and `Notes` captures living context that does not fit cleanly in canonical fields.

### DEBT-23 - Enquiry endpoint needs Vercel Firewall rate limiting

- `Priority`: `P1`
- `Size`: `M`
- `Priority Rationale`: This is `P1` because endpoint-level checks still allow a determined script to send many valid-looking requests unless the platform throttles repeated POSTs before email delivery. It is not `P0` because no active abuse incident is recorded and a conservative first rule can be added incrementally.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `DEBT-3` split after `DEBT-5` resolution
- `Area`: Security, Vercel Firewall, API, Email
- `Problem`: `POST /api/enquiry` has no edge or platform rate limit, so repeated valid-looking submissions can still invoke the serverless function and potentially burn email quota.
- `Why It Matters`: Application-level validation protects payload shape, but it does not reduce repeated request volume before function invocation or provider calls.
- `Preferred Direction`: Add a Vercel Firewall rate-limit rule scoped to `POST /api/enquiry`, keyed by IP, with a conservative fixed window and deny action once exceeded.
- `Resolution Path`: Confirm the intended threshold, add or stage the Vercel Firewall rule through the dashboard/CLI/API, verify the React form and endpoint-level native fallback handle a blocked request safely, and record the live rule details in project docs or the archive when resolved.
- `Next Action`: Choose a first threshold, likely a small number of submissions per IP per 10 minutes, then add the platform rule in log/observe mode first if the current Vercel plan and tooling make that practical.
- `Resolved When`: A deployed Vercel Firewall rate-limit rule protects `POST /api/enquiry`, blocked repeat submissions do not reach email delivery, and the public form still collapses blocked attempts into the generic safe failure state.
- `Related Items`:
  - `DEBT-3`: Archived code-level request-shape checks complement this platform edge limit.
  - `DEBT-5`: Archived generic public error handling defines what visitors should see when blocked submissions fail in the form.
  - `DEBT-10`: Archived direct API coverage can be extended for any local 429/form-failure handling that remains testable outside Vercel.
  - `DEBT-11`: Explicit delivery configuration and platform rate limiting both reduce operational ambiguity around public submissions.
  - `SITE-6`: Browser form-flow tests should keep the visible failure state working when platform blocks occur.
- `Dependencies`: `None`
- `Notes`:
  - Vercel Firewall configuration may live outside the repo. If the rule is added through the dashboard, record the exact rule name, path/method conditions, threshold, key, and action when resolving this item.
  - Avoid CAPTCHA or challenge flows as the first implementation unless rate limiting and request-shape checks prove insufficient. The enquiry form should remain low-friction for legitimate visitors.
  - If Bot Protection is enabled later, test it carefully against both React `fetch` submissions and endpoint-level native form posts.
- `Links`: `api/enquiry.ts`, `vercel.json`, `src/pages/contact/Contact.tsx`

### DEBT-39 - Visit timelines need persisted causal ordering

- `Priority`: `P1`
- `Size`: `M`
- `Priority Rationale`: This is `P1` because the private dashboard presents interleaved page and enquiry-event journeys as ordered operational data, but request arrival order can differ from browser action order. The current same-document queue substantially reduces the normal client race, so this is not `P0`.
- `Status`: `Open`
- `Detected`: 2026-08-15
- `Source`: Local analytics code review
- `Area`: Analytics, Browser, API, Database, Reporting
- `Problem`: Page views and visit events contain UUIDs and server receipt timestamps but no shared per-visit causal sequence. Same-document browser observations are sent serially, yet overlapping requests across reloads, restored documents, copied sessions, and server-authored enquiry outcomes can still reach separate functions out of causal order; reporting then orders by server time and random UUID.
- `Why It Matters`: A landing page can appear after a later route, an enquiry outcome can be visually separated from its triggering attempt, `started_at` can reflect the first request received rather than the first page viewed, and the displayed journey can be misleading precisely when navigation is rapid or connectivity is uneven.
- `Preferred Direction`: Add a browser-assigned monotonic observation sequence scoped to each visit, define how server-authored outcomes relate to their triggering browser action, validate and store that contract, and order reports causally while retaining server timestamps as receipt times.
- `Resolution Path`: Define sequence behavior for page views, client events, server events, refreshes, BFCache restoration, sessionStorage copies, retries, and conflicting observations; add a migration and payload validation; update idempotent storage and report ordering; then cover deliberately reordered requests against a real Postgres instance.
- `Next Action`: Design the sequence/conflict contract and a database integration test that submits later sequence numbers before earlier ones.
- `Resolved When`: Page views and events render in causal order despite out-of-order function/database arrival, and concurrency is verified against Postgres rather than only scripted row mocks.
- `Related Items`:
  - `DEBT-38` (archived): Production credentials are isolated from non-production; a disposable database would still be needed for real concurrency verification.
- `Dependencies`: `None`
- `Notes`:
  - The current recorder serializes page and client-event fetches within one active document, and the repositories retry conflicts hidden by a concurrent statement snapshot. Those fixes prevent the common rapid-SPA loss but do not create a persisted causal sequence across documents and server-authored outcomes.
- `Links`: `src/tracking/visits/VisitRecorder.tsx`, `src/tracking/visits/visitSession.ts`, `src/tracking/visits/visitEvents.ts`, `src/server/visits/repository.ts`, `src/server/visits/events/repository.ts`, `src/server/reporting/reader.ts`, `database/migrations/0001_create_visit_ledger.sql`, `database/migrations/0004_create_visit_event_ledger.sql`, `tests/node/visits/visit-repository.test.mjs`, `tests/node/visits/visit-event-repository.test.mjs`

### DEBT-40 - Analytics reporting reads need bounded pagination

- `Priority`: `P2`
- `Size`: `M`
- `Priority Rationale`: This is `P2` because current traffic is small and the route is authenticated, but daily, monthly, visitor-history, and both exclusion lists have no row or page-view bound. A noisy period, long retained visitor history, or write-endpoint abuse can eventually exceed function time, memory, or response limits.
- `Status`: `Open`
- `Detected`: 2026-08-15
- `Source`: Local analytics code review
- `Area`: Analytics, API, Database, Performance, Resilience
- `Problem`: The reporting APIs return every visit for a selected day, every outcome-bearing visit for a selected calendar month, every visit for a selected visitor, or every summary for the selected visitor or enquiry exclusion list. Visit reports JSON-aggregate every associated page view and event in one response. The dashboard and contracts have no cursor, limit, truncation state, or continuation action.
- `Why It Matters`: A single oversized report can make the protected dashboard unavailable and amplify the existing absence of platform rate limiting on the public visit recorder.
- `Preferred Direction`: Add deterministic cursor pagination and explicit server-side limits for visits and page journeys, with dashboard continuation states that never imply a partial response is complete.
- `Resolution Path`: Choose operational limits from realistic traffic, extend the validated request/response contract with opaque cursors, keep ordering stable, add continuation UI, and test boundary/truncation behavior.
- `Next Action`: Measure current retained row/page counts and define the first daily, monthly, visitor-history, excluded-list, and per-visit page caps before changing the API contracts.
- `Resolved When`: Every analytics read has enforced deterministic bounds, the dashboard can continue through larger reports, and limit behavior is covered at the API and UI layers.
- `Related Items`:
  - `DEBT-38` (archived): The resolved deployment isolation prevents preview data from consuming production report capacity.
  - `DEBT-23`: The enquiry endpoint has a separate platform rate-limit need; the visit and visit-event endpoints need an equivalent operational decision.
- `Dependencies`: `None`
- `Notes`:
  - The protected Basic-auth boundary limits who can request reports but does not bound the amount of data a valid request can serialize.
- `Links`: `api/analytics.ts`, `src/server/reporting/request.ts`, `src/server/reporting/reader.ts`, `src/server/reporting/exclusions.ts`, `src/server/reporting/enquiry-exclusions.ts`, `src/shared/reporting/reports.ts`, `src/shared/reporting/validation.ts`, `src/dashboard/analytics/reports/useAnalyticsReport.ts`, `src/dashboard/analytics/reports/DailyPage.tsx`, `src/dashboard/analytics/reports/EnquiriesPage.tsx`, `src/dashboard/analytics/reports/ExcludedPage.tsx`, `src/dashboard/analytics/journey/VisitorJourneyPage.tsx`

### DEBT-9 - Type checking does not cover tests, scripts, or most config code

- `Priority`: `P2`
- `Size`: `M`
- `Priority Rationale`: This is `P2` because important tests, scripts, and config code still sit outside the main TypeScript safety net. It is not `P1` because runtime behaviour is covered partly by build and browser checks today.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `docs/reports/2026-06-17-technical-code-review.md`
- `Area`: TypeScript, Tooling, API
- `Problem`: The main TypeScript config covers `src` and the enquiry API, and a dedicated config now covers both Playwright specs. Direct JavaScript tests, scripts, and most config files remain outside normal type checking.
- `Why It Matters`: Important build, deploy, test, and serverless code can drift without type feedback.
- `Preferred Direction`: Add dedicated typecheck coverage for tests, config, and scripts.
- `Resolution Path`: Add a separate typecheck path for tests and scripts first, then decide how much config code should join it without slowing ordinary builds.
- `Next Action`: Extend explicit type verification to the project scripts and key configuration files without weakening the dedicated Playwright check.
- `Resolved When`: Tests, scripts, and key config files have an explicit type verification path in local checks or CI.
- `Related Items`:
  - `DEBT-1`: A broader typecheck path can strengthen the restored public-site release gate.
  - `DEBT-8`: Route metadata, prerender scripts, and tests are part of the non-`src` code that may need type or parity coverage.
  - `DEBT-10`: Archived API tests provide baseline runtime protection alongside the TypeScript enquiry endpoint.
  - `DEBT-16`: Runtime/package-manager pinning helps keep expanded tooling checks stable across environments.
- `Dependencies`: `None`
- `Notes`:
  - 2026-07-23: Added `tests/tsconfig.json` and `npm run typecheck:tests`; `qa`, `qa:site`, and `qa:analytics` now typecheck the public-site Playwright specs before browser testing.
  - 2026-08-28: The dedicated test config now typechecks both the public-site and isolated analytics Playwright specs.
- `Links`: `tsconfig.json`, `tsconfig.node.json`, `tests/`, `scripts/`, `api/enquiry.ts`

### DEBT-11 - Email delivery configuration is implicit

- `Priority`: `P2`
- `Size`: `S`
- `Priority Rationale`: This is `P2` because implicit production delivery settings can cause subtle operational drift, but the likely fix is narrow configuration validation and documentation.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `docs/reports/2026-06-17-technical-code-review.md`
- `Area`: API, Configuration, Email
- `Problem`: The enquiry API can fall back to a hard-coded recipient while the public display email is configured separately in client data.
- `Why It Matters`: Production delivery settings should be explicit so submissions do not silently route to an unintended address or drift from the public contact details.
- `Preferred Direction`: Require `RESEND_API_KEY`, `ENQUIRY_FROM_EMAIL`, and `ENQUIRY_TO_EMAIL` in production, and document whether public display email and delivery recipient must match.
- `Resolution Path`: Define required production email environment variables, validate them before sending, and document the relationship between public display email and private delivery recipient.
- `Next Action`: Add production config validation and tests for missing required email settings.
- `Resolved When`: Production cannot use accidental email defaults, missing config fails safely, and public/delivery email relationship is documented.
- `Related Items`:
  - `DEBT-3`: Endpoint hardening and delivery configuration both reduce operational risk around public submissions.
  - `DEBT-4`: Server-side email rendering should use the same explicit delivery configuration.
  - `DEBT-5`: Archived generic public error handling gives missing-configuration failures their visitor-safe response shape.
  - `DEBT-10`: Archived direct API coverage already covers missing config and provider failure baselines that this item can extend.
- `Dependencies`: `None`
- `Notes`:
  - 2026-06-27: Public display email and API fallback/failure messaging were aligned to `joel@vivecounselling.com.au`; this item remains open for production environment validation and documenting the intended `ENQUIRY_TO_EMAIL` / `ENQUIRY_FROM_EMAIL` relationship.
- `Links`: `api/enquiry.ts`, `src/shared/enquiry/contact.ts`

### DEBT-15 - Public page CSS is globally bundled and relies on naming discipline

- `Priority`: `P2`
- `Size`: `M`
- `Priority Rationale`: This is `P2` because global page CSS can create future cascade and bundle problems, but current naming discipline appears to keep the risk manageable.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `docs/reports/2026-06-17-technical-code-review.md`
- `Area`: CSS, Routing, Maintainability
- `Problem`: Public pages import global page styles, so page-scoped CSS joins one production cascade and bundle even when classes are disciplined.
- `Why It Matters`: As page CSS grows, accidental cross-page selectors, cascade surprises, and bundle growth become more likely.
- `Preferred Direction`: Keep page-root prefix rules strict for now, and consider route-level lazy loading or CSS Modules if page CSS continues to expand.
- `Resolution Path`: Document and enforce page-root naming expectations first, then revisit route-level CSS loading or stronger scoping only if page CSS growth creates concrete problems.
- `Next Action`: Document the page-root prefix rule and add this risk to future CSS cleanup considerations.
- `Resolved When`: Page-specific CSS either has an explicit naming/scoping policy that is followed, or a stronger scoping/lazy-loading strategy is adopted.
- `Related Items`:
  - `SITE-2`: Responsive QA can reveal cross-page cascade issues caused by global page CSS.
  - `SITE-4`: Performance and image delivery review may also need to consider route-level CSS/JS growth.
- `Dependencies`: `None`
- `Notes`:
  - 2026-08-15: The Crisis Support review confirmed a concrete cascade-order failure: the production bundle placed page CSS before equal-specificity shared rules, leaving several colour and hero-spacing declarations inert. The route now uses deliberate higher specificity for its compact eyebrow exception and otherwise consumes the supported site-hero spacing and foreground roles. The broader bundling and scoping decision remains open.
- `Links`: `src/app/App.tsx`, `src/pages/`, `src/pages/**/*.css`

### DEBT-24 - Live Vercel deployment smoke testing is manual

- `Priority`: `P2`
- `Size`: `S`
- `Priority Rationale`: This is `P2` because repository-level build and artifact tests now lock down canonical metadata and fallback files, but live Vercel aliases, deployment protection, clean URLs, redirects, and custom 404 serving can still drift outside local QA.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `DEBT-6` implementation
- `Area`: Deployment, Routing, Metadata, QA
- `Problem`: Local QA verifies generated artifacts, but no automated or documented post-deploy smoke test verifies the current Vercel production or preview URL behaviour after deployment.
- `Why It Matters`: Vercel can differ from local preview for alias protection, clean URL redirects, platform 404 serving, and generated artifact delivery.
- `Preferred Direction`: Add a small live smoke script or documented checklist for a deployed Vercel URL that checks canonical metadata, `robots.txt`, `sitemap.xml`, `/about` and `/fees` redirects, clean URL behaviour, and an unknown path serving the app-powered 404 fallback.
- `Resolution Path`: Start with a script that accepts `PLAYWRIGHT_BASE_URL` or `VERCEL_SMOKE_URL`, avoids deployment by itself, and can run against a preview or production URL after deployment.
- `Next Action`: Re-run the canonical unknown-path and clean-URL smoke checks after the prerendering branch is deployed, then decide whether to preserve them as a local command, CI-only command, or post-deploy checklist.
- `Resolved When`: A repeatable live Vercel smoke check verifies the selected deployed URL without relying on manual browser inspection.
- `Related Items`:
  - `DEBT-6`: Archived repo-level canonical and 404 fallback lock-down created this live verification follow-up.
  - `DEBT-8`: Route-manifest or parity work can share route lists and redirect expectations with this smoke check.
  - `SITE-3`: Public SEO/metadata QA can reuse the live canonical, sitemap, robots, and noindex checks.
- `Dependencies`: `None`
- `Notes`:
  - Do not make this smoke script deploy or promote by itself. Deployment should remain an explicit operator action unless a future CI/CD item decides otherwise.
  - Account for Vercel Deployment Protection: protected preview URLs may require MCP access, a bypass token, or a trusted automation source.
  - 2026-07-13 manual baseline: the canonical host returned the generated generic fallback with HTTP 404 for an arbitrary path; `/404.html` returned a permanent clean-URL redirect to `/404`; both activated pages displayed the resulting browser pathname without console or page errors. The deployed bundle predates the prerendering branch's activation marker, so that exact observable contract remains pending deployment.
- `Links`: `vercel.json`, `tests/browser/public-site/routes.spec.ts`, `scripts/build/prerender-route-metadata.mjs`

### DEBT-27 - Runtime head metadata can drift after client-side navigation

- `Priority`: `P2`
- `Size`: `M`
- `Priority Rationale`: This is `P2` because first-response metadata is generated and build-validated, but hydrated navigation can leave stale canonical or social tags in the live DOM. It is not `P1` while crawlers primarily consume first-response HTML and the build validates generated page shells.
- `Status`: `Open`
- `Detected`: 2026-06-18
- `Source`: Fresh site debt review
- `Area`: Metadata, Routing, SEO, Accessibility
- `Problem`: Public pages and `NotFound` call `useDocumentMetadata`, which updates title, description and robots metadata. Canonical, OG and Twitter metadata are generated separately by `scripts/build/prerender-route-metadata.mjs` and are not updated by the runtime hook.
- `Why It Matters`: A visitor or bot that navigates within the hydrated app can see canonical or social metadata from the first loaded route rather than metadata appropriate to the current route.
- `Preferred Direction`: Replace the narrow title/description hook with a route-aware head metadata helper that owns title, description, canonical, OG/Twitter tags, and route-specific robots state in one place.
- `Resolution Path`: Define the runtime head contract from `routeMetadata.json`, update public routes and `NotFound` to use the shared helper, and add a browser test that navigates between public and not-found routes while checking the live head.
- `Next Action`: Add a small failing test that navigates from a public route to a not-found path and verifies canonical and social metadata no longer describe the previous public route, then define the shared runtime head contract.
- `Resolved When`: Hydrated route changes keep title, description, canonical, OG/Twitter tags, and robots policy aligned with the current route.
- `Related Items`:
  - `DEBT-8`: Route parity coverage can help keep runtime metadata expectations aligned with route metadata data.
  - `DEBT-26`: Archived social image work means the runtime metadata helper should preserve the configured social image path.
  - `SITE-3`: Public SEO and metadata QA should include live DOM metadata where it matters.
- `Dependencies`: `None`
- `Notes`:
  - `NotFound` sources its title, description, heading, and robots directive from `routeMetadata.json` and uses the shared metadata hook, including robots cleanup. Public-to-not-found navigation can still retain canonical and social tags from the previous route.
- `Links`: `src/app/useDocumentMetadata.ts`, `src/pages/not-found/NotFound.tsx`, `src/app/routeMetadata.json`, `scripts/build/prerender-route-metadata.mjs`, `tests/browser/public-site/routes.spec.ts`

### DEBT-29 - Route changes lack focus restoration and a skip-link baseline

- `Priority`: `P2`
- `Size`: `S`
- `Priority Rationale`: This is `P2` because keyboard and screen-reader users can lose context on SPA route changes, but the fix should be narrow and behaviour-preserving.
- `Status`: `Open`
- `Detected`: 2026-06-18
- `Source`: Fresh site debt review
- `Area`: Accessibility, Routing, Navigation
- `Problem`: `ScrollToTop` scrolls to the top on pathname changes, but the shared shell does not move focus to the new page's main content or provide a skip link to bypass the repeated header navigation.
- `Why It Matters`: Visual scroll restoration is not enough for keyboard and assistive-technology users; after navigation, focus can remain on the old link/header area while the page content changes elsewhere.
- `Preferred Direction`: Add a production skip link and a small route-focus policy that moves focus to the main landmark or first heading after navigation without creating visible focus jumps for pointer users.
- `Resolution Path`: Add a skip link in `Layout`, give the main content a stable focus target, update route-change handling, and cover keyboard navigation in a focused browser test.
- `Next Action`: Prototype the smallest route-focus helper that cooperates with existing page-owned `<main>` elements.
- `Resolved When`: Keyboard users can bypass navigation and client-side route changes place focus on an appropriate page content target.
- `Related Items`:
  - `docs/checklists/ACCESSIBILITY-MONITOR.md`: Owner-directed accessibility review records route focus and bypass-navigation behaviour.
  - `SITE-7`: Reduced-motion and route-focus behaviour should both respect user accessibility preferences.
- `Dependencies`: `None`
- `Notes`:
  - Current public-site tests assert one main landmark, but they do not check focus movement or bypass navigation.
- `Links`: `src/components/Layout.tsx`, `src/app/ScrollToTop.tsx`, `src/pages/`, `tests/browser/public-site/routes.spec.ts`

### DEBT-30 - Shared navigation disclosure semantics remain incomplete

- `Priority`: `P2`
- `Size`: `M`
- `Priority Rationale`: This is `P2` because the header is the primary way visitors move through the site, and submenu/menu semantics affect keyboard and assistive-technology use. It is not `P1` while links remain present and the mobile menu exposes `aria-expanded`.
- `Status`: `Open`
- `Detected`: 2026-06-18
- `Source`: Fresh site debt review
- `Area`: Accessibility, Navigation, Tests
- `Problem`: Desktop submenus open through hover/focus CSS without explicit disclosure state such as `aria-haspopup`/`aria-expanded`. The mobile menu now has focused Escape, focus-return, and scroll-lock restoration coverage, but its initial focus and tab-order expectations have not received the same audit.
- `Why It Matters`: Navigation may be visually usable while remaining ambiguous to assistive technology, and the remaining desktop and mobile keyboard expectations are not yet explicit enough to prevent regressions.
- `Preferred Direction`: Audit the header against a clear navigation pattern, preserve the existing mobile close/focus baseline, add only the semantics and focus handling that match the chosen pattern, and cover the remaining desktop and mobile keyboard flows with focused tests.
- `Resolution Path`: Decide whether desktop parent items are simple links with hover/focus submenus or true disclosure buttons, then align ARIA, focus lifecycle, Escape behaviour, and tests with that decision.
- `Next Action`: Add a navigation accessibility audit note or failing browser test for keyboard access to the desktop Inclusion submenu and the mobile menu's initial-focus/tab-order flow.
- `Resolved When`: Header navigation has documented semantics and tests for keyboard submenu access, mobile menu open/close, Escape handling, and focus return.
- `Related Items`:
  - `DEBT-29`: Skip-link and route-focus work covers page navigation context; this item covers the header menu interaction itself.
  - `docs/checklists/ACCESSIBILITY-MONITOR.md`: Owner-directed accessibility review includes primary navigation behaviour.
  - `docs/checklists/RESPONSIVE-MONITOR.md`: Owner-directed responsive review includes the mobile menu layout and interaction path.
- `Dependencies`: `None`
- `Notes`:
  - Avoid turning the header into a complicated app-menu widget unless the audit shows that a simpler link-plus-submenu pattern cannot meet the site's needs.
  - 2026-09-16: Articles redesign verification found the existing shared header overflows at a 390px viewport with the root text size enlarged to 200% (629px content width). Include text enlargement in the header review; the redesigned article content reflows within 390px.
  - `tests/browser/public-site/navigation.spec.ts` verifies that Escape closes the mobile menu, restores focus to the toggle, resets `aria-expanded`, and restores the previous body overflow value.
- `Links`: `src/components/Layout.tsx`, `src/styles.css`, `tests/browser/public-site/navigation.spec.ts`

### DEBT-16 - Runtime and package-manager expectations are not pinned

- `Priority`: `P3`
- `Size`: `XS`
- `Priority Rationale`: This is `P3` because runtime/package-manager drift is real but lower urgency than visitor-facing, API, QA, and design-system ambiguity. The likely fix is tiny once the intended versions are confirmed.
- `Status`: `Open`
- `Detected`: 2026-06-17
- `Source`: `docs/reports/2026-06-17-technical-code-review.md`
- `Area`: Tooling, Build, Deployment
- `Problem`: The project uses modern Vite/plugin tooling but does not declare expected Node or package-manager versions in `package.json`.
- `Why It Matters`: Local, CI, and Vercel environments can drift and produce avoidable install or build differences.
- `Preferred Direction`: Add `engines.node` and `packageManager` entries that match the intended development and deployment environment.
- `Resolution Path`: Confirm the intended Node and npm versions, add explicit metadata to `package.json`, and verify install/build behaviour in the normal local path.
- `Next Action`: Confirm the intended Node and npm versions, then pin them in `package.json`.
- `Resolved When`: Runtime and package-manager expectations are explicit and available to local tooling and deployment environments.
- `Related Items`:
  - `DEBT-1`: Stable runtime/tooling expectations help keep the restored QA gate reproducible across machines.
  - `DEBT-6`: Archived production build validation and fallback handling benefit from consistent runtime behaviour.
  - `DEBT-9`: Expanded typecheck and script coverage is easier to trust when Node and package-manager versions are pinned.
- `Dependencies`: `None`
- `Notes`:
- `Links`: `package.json`

### DEBT-44 - Lighthouse runner owns avoidable shell-launch logic

- `Priority`: `P3`
- `Size`: `S`
- `Priority Rationale`: Local tooling complexity with a concrete platform-dependent argument path; no failed audit was reproduced.
- `Status`: `Open`
- `Detected`: 2026-09-14
- `Source`: Cleanup tooling inspection, rechecked against the installed Lighthouse CLI metadata.
- `Area`: Scripts, Tooling
- `Problem`: `scripts/qa/run-lighthouse.mjs` launches a `.cmd` shim through a manually quoted shell command on Windows, but passes an argument array on other platforms. It also has no child-process `error` listener.
- `Why It Matters`: The wrapper must maintain shell quoting and startup-failure handling even though Lighthouse exposes a Node CLI, as the analytics QA runner already uses for its tools.
- `Preferred Direction`: Launch the resolved Lighthouse Node CLI using `process.execPath` and an argument array, with explicit startup-error handling.
- `Resolution Path`: Replace the shell/shim branch, preserve audit flags and output handling, and check argument forwarding and spawn failures using a substituted child process.
- `Next Action`: Resolve the package CLI entry and define the runner's launch-failure result.
- `Resolved When`: All supported platforms share one shell-free launch path and startup errors produce a clear nonzero failure.
- `Related Items`: `DEBT-16` concerns runtime versions; this item concerns process invocation.
- `Dependencies`: `None`
- `Notes`: Installed `lighthouse/package.json` maps its CLI to `cli/index.js`. No Lighthouse audit or browser was launched for this record.
- `Links`: `scripts/qa/run-lighthouse.mjs`, `scripts/qa/run-analytics-qa.mjs`, `package.json`

### DEBT-45 - Analytics QA preview lifecycle handling is incomplete

- `Priority`: `P3`
- `Size`: `S`
- `Priority Rationale`: Concrete failure-path gaps in a local QA helper; the normal preview flow was not shown to fail.
- `Status`: `Open`
- `Detected`: 2026-09-14
- `Source`: Cleanup tooling inspection and follow-up source trace.
- `Area`: Scripts, Process lifecycle
- `Problem`: The preview child in `scripts/qa/run-analytics-qa.mjs` has no `error` listener, although the same file's `run()` helper handles spawn errors. Readiness and shutdown detect completion only through `exitCode`; they do not account for `signalCode`. `stopPreview()` also ignores failure of its final bounded exit wait.
- `Why It Matters`: Failed launches lack controlled reporting, a signal-terminated child can be treated as running, and shutdown can finish without confirming that its process stopped.
- `Preferred Direction`: Make preview startup, exit-by-code, exit-by-signal and bounded shutdown explicit within this helper.
- `Resolution Path`: Handle spawn errors, recognise either terminal state, report shutdown timeout, and cover these paths with fake child-process events.
- `Next Action`: Isolate the lifecycle functions enough to test failure paths without starting the analytics browser suite.
- `Resolved When`: Launch failure, early exit, signal termination and shutdown timeout each settle predictably with focused tests.
- `Related Items`: `DEBT-44` concerns a separate tool's launch path; neither item requires a shared process framework.
- `Dependencies`: `None`
- `Notes`: Source-backed finding; no process failure or dashboard browser scenario was executed for this record.
- `Links`: `scripts/qa/run-analytics-qa.mjs` (`runPreviewTests`, `waitForPreview`, `waitForExit`, `stopPreview`)

### DEBT-48 - Vite tooling needs a patched Picomatch release

- `Priority`: `P3`
- `Size`: `XS`
- `Priority Rationale`: The high-severity npm finding is confined to the development dependency tree. The runtime-only audit reports zero high findings after the lockfile update.
- `Status`: `Open`
- `Detected`: 2026-11-18
- `Source`: `npm audit` and the [Picomatch advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
- `Area`: Security, Development tooling
- `Problem`: Vite and Tinyglobby resolve to Picomatch 4.0.7. The advisory lists no patched release as of 2026-11-18.
- `Why It Matters`: The vulnerable glob matcher can consume excessive CPU when it processes a crafted pattern.
- `Preferred Direction`: Keep the current Vite major version and update the dependency chain when a patched release is available.
- `Resolution Path`: Refresh the lockfile to pick up patched Picomatch, then verify the Vite build, local preview and full npm audit.
- `Next Action`: Check the advisory and npm for a patched release before updating the affected dependencies.
- `Resolved When`: `npm audit` clears the Picomatch advisory and its dependent entries, and the build and preview pass.
- `Related Items`: None
- `Dependencies`: `None`
- `Links`: `package-lock.json`, `vite.config.ts`

## Resolved Item Archive

Resolved and superseded `DEBT-*` items live in [archive/project-debt-archive.md](archive/DEBT-ARCHIVE.md). Search that file only when historical implementation or a retired stable ID matters.
