# Decisions And Milestones

Consequential decisions and milestones that help later work. Git retains detailed implementation history and earlier versions of these entries. This file holds the current month's milestones; completed months live in the [history archive](archive/README.md#task-history).

## How To Use This Log

- Search relevant history when continuing work or investigating why something changed; the log is optional context, not a prerequisite for every task.
- Use [SYSTEM.md](../reference/SYSTEM.md) for current system understanding and source owners, [AGENTS.md](../../AGENTS.md) for working rules, and the [project map](../README.md) for specialist guidance. Dated descriptions of old workflows or design contracts do not override their current owners.
- Use [project debt](DEBT.md) and the [site backlog](BACKLOG.md) for outstanding work. Historical verification and environment statements describe observations at that date, not present deployment status.
- Search this file and `archive/DECISIONS-*.md` together when a topic spans months. The archive index gives each month's main subjects.

## Admission Rule

- Record a consequential capability, behaviour or runtime boundary, an owner decision with lasting consequences, a governance change, or a significant release/migration/verification milestone. Ask whether the entry will help a later agent understand a decision or avoid rediscovering an important constraint.
- Skip routine fixes, CSS or wording refinements, review-only notes and step-by-step task progress. Tracker creation or closure alone does not warrant a milestone; the tracker retains its own history.
- Usually use 2-4 bullets: the outcome, the reason or tradeoff when recorded, and a link to the relevant current owner or source. Preserve useful decision context rather than listing files, selectors and every check. Do not invent a rationale retrospectively.
- Include environment, release or verification details when they change what later work can safely assume. Distinguish implementation, local/mocked checks, Preview verification and confirmed Production release; retain consequential gaps in their current owner as well as dated history.

## Maintenance

- Put newest dates first. Consolidate related steps into one milestone when the combined outcome is more useful; use the last change date in its heading and name earlier dates where sequence matters. Keep separate decisions or releases distinct.
- When adding the first entry for a new month, move completed months to `archive/DECISIONS-YYYY-MM.md` and update the archive index. Preserve links to moved entries or update their incoming references.
- Condense older history around decisions, outcomes and consequential transitions. Git preserves routine detail. Retain meaningful dates and tracker IDs; replace superseded pending statements with the recorded later outcome, and ensure unresolved work remains discoverable through its current owner. Routine log maintenance does not need its own milestone.

## 2026-12-29 - Design System Composition And Exploration

- The owner wants to reuse shared work and freely explore redesigns. [The design system](../guidance/DESIGN.md#the-design-system) now groups foundations, CSS patterns and React components in cascade layers. A page can override defaults locally and choose section spacing independently of surface colours.
- The development catalogue, usage command and design check share one source analysis. Broken dependencies and CSS parse errors block the check. Suggestions about reuse, documentation and styling stay advisory. The catalogue adds search, adjustable examples, snippets and links to consumers.
- The invitation, enquiry choices, service pages and generated metadata share [fees and durations](../../src/shared/enquiry/fees.ts).

## 2026-12-29 - Code Review Priorities

- The owner found that reviews often focused on defects and missing pieces while leaving awkward code and accumulated complexity intact.
- [Code Quality Pass](../../.agents/skills/code-quality-pass/SKILL.md) now asks reviewers to design for today's requirements, challenge whether whole concepts and their supporting code still need to exist, and improve working code line by line.

## 2026-12-24 - Design System Rebuild

- The design system is now its source. [src/design-system/](../../src/design-system/index.css) holds every supported item, each documented in an `@item` comment beside its code. The Markdown catalogues, legacy register and CSS review checklist were removed, and DEBT-13, DEBT-20, DEBT-21 and DEBT-37 closed with them, so no separate record has to be kept in step with the code. See [Design](../guidance/DESIGN.md#the-design-system).
- The owner reads the system at `/design-system`: one page with every item, a live example built from production code, where it is used and the current check result. Agents read the source.
- `npm run check:design`, also run by `test:node`, fails when an item is undocumented or unused, when the folder holds CSS no item lists, or when public CSS uses an item's internal names, a colour outside the palette, type outside the scale, or its own hover timing, underline or focus outline. Production CSS output did not change; two development-only colours moved to the Documents page.
- [Container](../../src/design-system/components/Container.tsx) owns the site width and responsive gutters.
- [Framed portraits](../../src/design-system/patterns/portrait.css) share a panel, frame and optional footer across four pages. Each page keeps control of the crop, placement and whether the portrait carries a caption or a link.
- The Inclusion pages now share an [editorial heading](../../src/design-system/foundations/typography.css) and a [sage section](../../src/design-system/patterns/sections.css). The hub's partial overlay keeps its own layout and uses the same sage material.
- Every public control takes its keyboard focus ring from [one implementation](../../src/design-system/foundations/focus.css): a 3px cedar outline, light on dark materials. An audit of 585 controls had found 25 near-identical rings, 228 of them under the 3:1 contrast minimum; pages no longer write focus outlines.
- Public type has [one scale](../../src/design-system/foundations/typography.css) of sizes, line heights, letter spacing and four weights, plus a shared label role. The owner asked for near-identical values to be merged, so 111 font sizes became 13 and small size changes appear across the site. Type composed for one page, such as the Home and Crisis Support statements, keeps its own size as a named custom property. The private dashboard keeps its earlier values.
- Full-width page bands come from four [editorial sections](../../src/design-system/patterns/sections.css): paper, warm, sage and dark. Three near-identical dark greens became one, and every section now has 60px of vertical space, or 48px on phones, where pages had used 48px, 56px and 60px at different widths.
- Actions take one of three shapes: a [button](../../src/design-system/patterns/button.css), an [arrow link](../../src/design-system/patterns/links.css) or a [text link](../../src/design-system/patterns/links.css). They replaced six separate filled buttons, four serif arrow links and about 17 underline styles, and every hover change now takes [160ms](../../src/design-system/foundations/motion.css). "Send enquiry" lost its rounded corners and shadow to match the rest. Crisis Support keeps its red call button, through the button's colour hooks, and its own phone-number buttons.

## 2026-12-22 - Site Name And Organization Locality

- Google still showed the domain instead of a site name six months after `WebSite` data was added; the owner confirmed other practices abroad are also called Vive Counselling. The alternate site name changed from the generic `Vive` to `Vive Counselling Australia`, which Google considers when it is not confident in the preferred name.
- At the owner's direction, `Organization` now carries the public locality Perth, WA, AU, revising the July decision to keep it address-free. A street address and `LocalBusiness` data remain out. `Organization.sameAs` now also links the owner's Google Business Profile through its Knowledge Graph search URL.
- The homepage "About Vive" heading was kept: fitting "Vive Counselling" there needs a desktop layout change the owner did not choose. Current markup belongs to [route metadata](../../src/app/routeMetadata.json) and the [SEO monitor](../checklists/SEO-METADATA-MONITOR.md).

## 2026-12-21 - Practice Dashboard

- [Today, Schedule and Session tasks](../reference/SYSTEM.md#private-dashboard) separate preparation for the next appointment from reviewing a week or closing off older work. Links connect the six-week diary to actual bookings and return from client files to the originating list. The client finder searches the current caseload on demand. Search terms stay in memory.
- The [client file](../../src/dashboard/practice/client/ClientPage.tsx) uses the same 30-minute attendance threshold and usual gap calculation as the caseload. Short bookings remain visible. Linked clinical notes take precedence over date proximity so notes written later can still appear on the right booking.
- [Reports](../plans/ZANDA-API-CONNECTIVITY.md#practice-report) separates changes in session count and average invoiced fees. Monthly caseload movement reconciles opening and closing counts. Return checkpoints compare the same group within each observation window.

## 2026-12-21 - Client Continuity

- [Clients and Reports](../reference/SYSTEM.md#private-dashboard) separate day-to-day follow-up from analysis. Overview shares the Clients follow-up rules. Reports groups Summary, Retention and History. The owner uses invoiced fees for average income per client.
- [Retention](../plans/ZANDA-API-CONNECTIVITY.md#retention) follows clients for 28, 90 or 180 days from their first flagged session in the selected months. The owner wanted to understand returns beyond adjacent date comparisons. Keeping recent starts separate gives clients the same opportunity to return before they enter a rate.
- The owner follows up proactively. Show eligible clients without a next booking immediately after a completed session and give them more prominence after three days. The usual interval informs the owner's judgement without delaying a reminder.
- The owner can mark a break or ending with [On Hold or Closed in Zanda](../plans/ZANDA-API-CONNECTIVITY.md#follow-up-status). This is the dashboard’s first write to Zanda. It requires individual confirmation and removes the client from follow-up on Clients and Overview while preserving session tasks and reporting.

## 2026-12-17 - Practice Reporting

- The [practice report](../plans/ZANDA-API-CONNECTIVITY.md#practice-report) compares complete Perth days. The owner confirmed both invoice items and client type distinguish individual and couples sessions. The report prefers the session's invoice item because a profile's current type may change.
- The report separates session fees from receipts and shows aggregate website enquiries alongside practice activity. It makes no client-to-visitor matches. Local checks used synthetic records. Live labels and amounts remain unverified.
- The owner confirmed that the `Initial Appointment` flag alone identifies initial clients, even though initial sessions also have a distinct invoice item. Practice and [continuity](../plans/ZANDA-API-CONNECTIVITY.md#client-continuity) count each flagged profile once per period. This removes per-client history lookups. The original 28-day follow-up was expanded on 21 December.

## 2026-12-16 - Morning Appointments And Website Activity

- The [morning briefing](../reference/SYSTEM.md#morning-briefing) targets 7 am Perth time daily. The owner approved client names and requested personal appointments alongside them, without locations or breaks. The email goes only to the confirmed owner inbox, independently of enquiry routing.
- The briefing uses yesterday's aggregate website activity. No visitor journeys or clinical notes go into the email. Local checks used simulated calendar and email responses, and Preview SQL checks used synthetic records. Production delivery remains unverified.

## 2026-12-16 - The Practice Overview Becomes The Dashboard Home

- [The dashboard](../reference/SYSTEM.md#private-dashboard) opens at `/dashboard`. Overview, Billing and Analytics are the main destinations. Website reports have their own navigation under `/dashboard/analytics`. The owner confirmed that the old page URLs need no redirects.
- The page hierarchy changed while the protected `/api/analytics` endpoints and credential settings stayed in place. The dashboard source groups practice screens and website analytics separately, with Overview drawing from both.

## 2026-12-16 - Session Briefing Becomes A Client Page

- The session briefing is now a [client page](../plans/ZANDA-API-CONNECTIVITY.md#client-page) at `/analytics/overview/client?session=…`, opened at one booking. It still leads with what a session needs: a catch-up on the last session, what happened since, the next booking and money owed, with the newest clinical note open. Around that it shows the whole course of sessions, every clinical and admin note one at a time, the full Zanda profile and unpaid invoices.
- At the owner's request the page shows more client information, including the date of birth that previously stayed on the server. The owner does not use Zanda forms or referrals, so the page no longer reads forms and does not read referrals.
- The owner runs no group or multi-client sessions, so group handling was removed from Overview, the practice review and the client page, along with the client picker. The page uses the booking's first client.
- Every client file and note request verifies booking membership live. The [resource endpoints](../plans/ZANDA-API-CONNECTIVITY.md#request-caching-and-limits) now allow reuse of verified profile, appointment and invoice reads after that check. Note listings and text stay out of the cache. Checked with synthetic responses only.

## 2026-12-16 - Overview Rebuilt Around Follow-Up

- [Overview](../reference/SYSTEM.md#http-interfaces) now leads with the current or next session and a to-do list: ended sessions without an outcome, completed clinical note or invoice; unsent and overdue invoices; and failed form sends with no later enquiry. A read-only [practice review](../plans/ZANDA-API-CONNECTIVITY.md#practice-review) supplies the session checks, clients with nothing booked and four-week attendance.
- A new [Overview summary report](../reference/SYSTEM.md#reporting-semantics) gives 56 days of daily visits, paid visits and enquiries with recent enquiry outcomes, so Overview shows website activity without loading monthly visit histories.
- The owner has no booking-confirmation process and moves bookings from Pending straight to Completed. Overview and client pages therefore show no Pending or Confirmed status; an ended booking still awaiting an outcome shows **No outcome** and joins the to-do list.
- Bookings under 30 minutes, such as free consults, are checked for an outcome only. This rule comes from the API reference, not observed practice data, and may need tuning once live.
- Verified with synthetic Zanda responses, a mocked browser render, and the new database fixture test run against embedded PostgreSQL in place of Preview. No live Zanda or Preview data check yet; Preview has no Zanda key, so only the website panel can be checked there.

## 2026-12-16 - Zanda Connection Boundary

- Introduced a [server-only Zanda client](../reference/SYSTEM.md#manual-zanda-connection-check) with a manual connection check. The practice key can also change records, so the client exposes only specific read operations.
- [Overview](../reference/SYSTEM.md#http-interfaces) reads today's appointments and the following seven days independently of the website reports. The temporary record inspector was removed so the browser receives appointment summaries only. The key remains local and live appointment data has not been verified.
- The client separates [transport and operations](../plans/ZANDA-API-CONNECTIVITY.md#where-the-connection-belongs), with the dashboard's response shape in a shared contract. The Vite plugin hosts the same appointments handler behind its loopback guard so local and deployed requests follow the same query rules.
- To reduce repeated Zanda calls between views, the [request cache](../plans/ZANDA-API-CONNECTIVITY.md#request-caching-and-limits) retains selected validated raw responses in server memory for up to two minutes. This includes fields outside the dashboard contract. Clinical briefings always verify membership live. Each client limits outbound requests and honours rate-limit delays.
- The owner chose to open the previous session’s clinical note by default in the [private session briefing](../plans/ZANDA-API-CONNECTIVITY.md#client-page). The server checks the selected participant and previous appointment before returning the note. The page has a quick hide control and keeps no persistent copy.
- Verified with synthetic responses only. [Availability and booking](../plans/ZANDA-API-CONNECTIVITY.md#future-public-features) remain proposals.

## 2026-12-15 - Single Visitor Journey Page

- Replaced the visitor histories embedded in Daily, Enquiries and both Excluded lists with one [journey route](../reference/SYSTEM.md#private-dashboard), `/analytics/journey`. Each page had shown the same component with different controls and bot filtering. The single page always shows bots and both kinds of exclusion control, and it adds a lifeline, enquiry paths, a path to contact and pages read.
- [Path to contact](../reference/SYSTEM.md#reporting-semantics) follows the whole site through the first counted enquiry or the last recorded page. This keeps one-page visits and earlier exploration visible when investigating where activity stopped. Section visibility adds evidence on Home, Working with Joel, Contact and the shared invitation without collecting form contents. [Migration 0014](../../database/migrations/0014_add_section_visibility.sql) is required before deployment.
- Return context travels in router history state rather than the URL, so journey links stay clean; links opened in a new tab return to Daily. The Enquiries cost assumption moved into the URL so it survives the round trip; it now also survives reloads.
- Verified locally with unit tests for the journey derivations and a mocked browser render; no Preview or real-data check yet.

## 2026-09-18 - Instruction Structure Rebuilt Around Task Owners

- Rebuilt [AGENTS.md](../../AGENTS.md) as the core working agreement and direct task router. [Guidance](../README.md#task-guidance) now owns domain decisions and procedures, [reference](../reference/SYSTEM.md) owns system/practice facts, and this directory owns project memory. Existing release permissions, private analytics boundaries, public-writing preferences and the agreed design/reuse direction remain in force.
- Adopted uppercase document basenames with lowercase folders and `.md` extensions. Updated cross-references and the development document reader, including mechanical skill links; skill workflows and the CSS review were retained. The shared identity compatibility allowance remains explicit while source reconciliation continues.

## 2026-09-18 - Visual Guidance Balanced Identity, Reuse And Invention

- The owner clarified that public pages should share a recognisable identity and maintainable recurring components while encouraging interesting new components and creative composition. [Visual guidance](../guidance/DESIGN.md#visual-direction) now makes suitable reuse and content-led invention normal choices, replacing mandatory departure from existing page patterns.
- Governance granted a bounded compatibility allowance for existing identity tokens, the application shell, containment and standard actions so ordinary page work could reuse them directly, without promoting the remaining legacy system. The December [rebuild](#2026-12-24---design-system-rebuild) replaced that allowance with the current [design-system rules](../guidance/DESIGN.md#the-design-system). Directly needed shared variants or extractions are included in ordinary page work, with contract updates and affected-consumer verification; identity changes and broad migrations remain separately scoped.

## 2026-09-17 - AI Guidance Consolidated By Responsibility

- Kept task interpretation, permissions, verification scope, private analytics policy, and creative direction in [AGENTS.md](../../AGENTS.md). Detailed test standards and execution guidance now live in the [test guide](../../tests/README.md); shared-system lifecycle rules live in [governance](../guidance/DESIGN.md).
- Replaced repeated procedures in the project/design-system maps and the system guide with owner links, preserving the working rules while reducing the number of policy copies that must stay aligned.

## 2026-09-16 - Anchor Offset Derived From The Sticky Header

- Promoted `--site-anchor-offset` and replaced five arbitrary per-page `scroll-margin-top` values (84px, 92px, 96px, 100px and a viewport clamp) across Contact, Crisis Support, Articles, Privacy Policy, Working with Joel and the development workspace. The owner directed the site-wide reconciliation after the article quality pass surfaced the spread.
- The offset now derives from the header instead of guessing at it, so anchors follow the header down to its 66px narrow-screen height rather than over-shooting by a fixed 96px. `--site-header-height` moved from `.site-header` to `:root` so consumers outside the header can read it; the header box, its inner min-height and the mobile navigation were verified unchanged.
- Implemented in [layout.css](../../src/design-system/foundations/layout.css). Verified by rendered measurement at four widths and by unchanged full-page captures; no Preview check was needed for a scroll-position change.

## 2026-09-16 - Contact Hero Migrated To Shared Opening Roles

- Contact now uses `.site-hero__eyebrow` and `.site-hero__statement`, keeping only its page-owned statement measure and scale. The owner judged the catalogue note that Contact kept distinct page-owned heading roles and rule opacities to be agent-authored drift rather than intent, so the page adopted the shared roles and `--section-rule`, and the pattern and foundation records were corrected to match.
- The page keeps one underline tint and one quieter line for the hours-table interior; four near-identical cedar opacities were consolidated. Verified by rendered measurement: the eyebrow adopts the shared label metrics and the hero grows 0.7px, with no other section changing height.
- `--site-hero-statement-max-width` set on a page hero element does not win against `.site-hero`'s own declaration, so the measure belongs in the scoped statement override. Crisis Support still declares it that way and silently renders at the shared `18ch`.

## 2026-09-15 - Git Workflow Rebuilt Around Owner Checkpoints

- Corrected the September 10 staging safeguard, which stopped automatic integration but still directed agents to commit when they judged work complete. [AGENTS.md](../../AGENTS.md#git-and-release-workflow) now leaves routine working-branch changes uncommitted for IDE review until the owner directs the next Git step.
- Simplified Git authority around the requested action and destination: commit permits committing, push permits pushing, merge includes necessary commits and local merging, and promote includes commits, merges and pushes through the requested destination. Local commits and merges allow the owner to use IDE Sync; routine pushes and promotions do not include deployment checks.
- Aligned the analytics guidance with the absence of a local database: explicit Preview requests and substantial analytics changes warranting direct verification may include a working-branch commit and push for focused Preview checks. Routine dashboard browser checks remain with the owner, and Preview verification does not authorize integration or promotion.

## 2026-09-14 - Referrer Reporting Added

- Added the private Referrers report using the Pages interaction model. The owner selected all-visit coverage, combined `www.` variants, visit-count ranking and enquiry-visit counts without enquiry percentages. [Current scope](../reference/SYSTEM.md#reporting-semantics) owns the reporting definitions.
- Implemented on `work/referrer-dashboard` without storage or collection changes. Preview schema checks and read-only PostgreSQL fixture checks passed; dashboard presentation and interaction verification remain with the owner before release.

## 2026-09-10 - Milestone History Curated

- Consolidated June-August history into monthly summaries and reduced repeated September milestones, preserving significant decisions, rollout dates and verification limits while leaving implementation detail in Git.
- Tightened admission around lasting decision value, added monthly archiving and consolidation guidance, and linked historical subjects to current owners so old instructions remain distinguishable from active guidance.

## 2026-09-10 - Consult CTA First-Party Event Added

- Added a property-free `consult_cta_clicked` event when visitors activate the primary “Request a free consult” action in the shared Contact invitation; its existing page-view association identifies the source page without adding CTA metadata.
- Added the forward-only `0011_add_consult_cta_event.sql` migration and focused API, migration, browser, and private-timeline labelling coverage. The event remains first-party only; Preview and Production independently applied `0011` before the Production code release.

## 2026-09-10 - IDE Browser Workflow Aligned

- Made persistent Node, repository Playwright and installed Chrome the explicit IDE route, disabling four competing Vercel browser/verification skills while retaining other Vercel capabilities.
- Aligned automated Playwright tests with installed Chrome to remove the managed-browser download dependency. Retained bounded helper execution, cleanup, launch diagnostics and error capture before navigation.
- Rebuilt [VERIFICATION.md](../guidance/VERIFICATION.md) around readiness, grouped captures and cause-based troubleshooting; [AGENTS.md](../../AGENTS.md) retained ownership of verification scope.

## 2026-09-10 - Agent Working Rules Reorganized

- Reorganized [AGENTS.md](../../AGENTS.md) around task modes, relevant reading, engineering, Git flow and maintenance. Code reviews included justified fixes by default, while findings-only requests and documentation/copy assessments remained read-only unless changes were requested.
- Made focused, proportionate checks the default and placed dashboard browser verification with the owner through working-branch Preview when needed. Agents retained source and contract checks plus verification of affected public tracking/privacy boundaries.
- Removed mandatory site-backlog consultation and duplicated specialist procedures while preserving the working-branch to staging to master flow.

## 2026-09-10 - Public Writing Policy Rebuilt

- Rebuilt [writing direction](../guidance/WRITING.md) around natural writing, the commercial role of practice/service copy, proportionate factual checks and editorial freedom. Removed standing page-content hierarchies and placement instructions.
- Added [ARTICLES.md](../guidance/ARTICLES.md#writing-an-article) for authoring, evidence and APA references, separating it from [publication procedures](../guidance/ARTICLES.md#implementing-and-publishing). Recorded the owner's article preference as a blend of postgraduate research writing and a compelling blog article.
- Aligned routing and copywriter guidance without treating existing articles as fixed templates or assuming all public writing serves the same sales purpose.

## 2026-09-10 - Practice Reference Made Factual

- Replaced `practice-direction.md` with [PRACTICE.md](../reference/PRACTICE.md), preserving practice facts, expertise, lived experience, commitments and approach while removing messaging priorities and page-placement rules.
- Updated document and skill routing to the factual role. The separate public-writing milestone records the subsequent policy revision.

## 2026-09-10 - Agent System Guide Rebuilt

- Rebuilt [SYSTEM.md](../reference/SYSTEM.md) around capabilities, connected flows, source ownership, runtime/privacy boundaries and verification instead of granular page-presentation descriptions.
- Added source-backed context about local/deployed runtimes, rendering, enquiries, analytics, dates, configuration and migrations. Kept the Production migration difference as a dated observation requiring rechecking.

## 2026-09-10 - Phone Enquiries Added To Private Reporting

- Classified Contact phone-number clicks as enquiry signals across daily visits, monthly reporting, timelines and paid-keyword attribution while retaining the precise `phone_link_clicked` event in stored data.
- Separated form sends, phone enquiries, failed outcomes and form send rate; a number click did not prove a call was placed or answered. Current definitions belong to the [analytics system guide](../reference/SYSTEM.md#analytics-and-data-meaning).
- Recorded `0010_add_phone_link_event.sql` applied independently to Production ahead of deployment, bringing both environments through `0010` at this milestone. The consult CTA entry records the subsequent `0011` migration.

## 2026-09-09 - Contact Phone Analytics Added

- Added controlled `phone_link_clicked` events to GA4 and the first-party ledger for Joel's Contact-page phone link; crisis-support numbers remained excluded.
- Added `0010_add_phone_link_event.sql` and focused API, migration and browser contracts. The task recorded Preview at `0010` and Production at `0009` pending release; the [10 September phone-reporting milestone](#2026-09-10---phone-enquiries-added-to-private-reporting) records the subsequent Production application. Current recorded environment state belongs to the [system guide](../reference/SYSTEM.md#runtime-configuration-and-deployment).

## 2026-09-09 - Copywriter Rebuilt Around Natural Writing

- Rebuilt [copywriter](../../.agents/skills/copywriter/SKILL.md) around idiomatic wording, connected prose, functional context and proportionate expression; ordinary useful ideas no longer had to demonstrate originality or memorability.
- Established broad editorial freedom within the brief and fidelity for narrower edits, recasting owner-taste notes as reusable feedback and removing old page instructions, rejection lists and published-copy voice templates.
- Limited automatic invocation to editorial work on public-facing wording; other work required explicit invocation. Aligned writing and page-copy routing with this boundary.

## 2026-09-09 - Article Presentation And Sample States Removed

- Removed unused custom-presentation and sample states so every published article used one shared shell and appeared as an indexable sitemap entry. This retired the optional presentation mechanism introduced in August and used briefly for perfectionism in September.
- Centralised document title/robots metadata and made visible and structured breadcrumbs follow Articles to the current title, avoiding topic hierarchy without matching archive routes.
- Updated [article publishing](../guidance/ARTICLES.md#implementing-and-publishing), the system guide and ArticleHero's [component contract](../../src/design-system/components/ArticleHero.tsx) to match the simplified model.

## 2026-09-09 - Contact Invitation Redesigned

- Replaced the compact closing invitation across its five consumers with the owner-selected two-part invitation/fees composition and closing action row, recomposed in reading order on narrower screens.
- Preserved the consult explanation, contact choices and individual/couples fees within the shared [ContactInvitation contract](../../src/design-system/components/ContactInvitation.tsx).

## 2026-09-09 - Public Route Metadata Refined

- Implemented the owner-selected search/social wording review, clarifying Australia-wide online delivery and distinct route purposes while preserving explicitly approved metadata.
- Expanded practice, practitioner, service and offer descriptions in structured data. Current emitted metadata and its owners are mapped in [current scope](../reference/SYSTEM.md#rendering-routing-and-discoverability).

## 2026-09-09 - Kink-Aware Therapy Article Expanded

- Revised the article twice that day, ending with the owner-supplied expanded account of disclosure, therapist competence, wellbeing, relationships, trauma, consent and counselling, supported by 22 linked references.
- Set the visible/metadata title to `Kink-Aware Therapy and the Psychology of BDSM`, replaced the abstract/search description and preserved the canonical route and recorded substantive revision date. [Article publishing](../guidance/ARTICLES.md#implementing-and-publishing) owns the content workflow.

## 2026-09-09 - Self-Critical Perfectionism Article Republished

- Replaced the earlier publication with the supplied expanded draft and 20 linked sources, restored it to the Articles index, and set its publication date to 9 September while retaining the canonical route and concise metadata title.
- Returned it to standard Markdown and removed its page-specific React body/styles. The optional presentation mechanism was subsequently retired in the separate article-model milestone above.

## 2026-09-04 - Article Citations Made Addressable

- Linked the kink article's in-text citations to stable author/year reference anchors that survive bibliography reordering and the local editor.
- Added visible selected-reference feedback after in-page jumps. The citation and reference model is documented in [article publishing](../guidance/ARTICLES.md#implementing-and-publishing).

## 2026-09-04 - Direct Phone Contact Added

- Added Joel's public number as an accessible `tel:` link beside email, with direct contact details and practice hours beneath the enquiry introduction.
- Kept the form as the primary Contact route; subsequent phone tracking and reporting have separate milestones above.

## 2026-09-04 - Kink Article Search Language And Route Changed

- Adopted `kink-aware therapy` as the primary visible/search phrase and moved the article to `/articles/kink-aware-therapy`, permanently redirecting its former URL.
- Updated canonical, sitemap, structured-data and internal route sources, added a specialist-service link, and recorded the substantive revision date.

## 2026-09-04 - Unintended Web-App Installation Removed

- Removed the web-app manifest and discovery link so mobile browsers no longer received metadata promoting Vive as an installable standalone app.
- Retained favicon, touch/device icons and browser theme metadata.

## 2026-09-02 - First-Party Analytics Collection Expanded

- Added controlled Instagram, LinkedIn and email-link events linked to the active visit/page independently of GA and Clarity. Added request-derived coarse location: Australian state/territory or overseas country, with no stored city, postcode, coordinates or raw IP.
- Added migrations `0008_add_contact_link_events.sql` and `0009_add_visit_location.sql` with focused contracts. The task recorded Preview and Production independently migrated through `0009`, and the combined staging deployment ready before release. Current procedure belongs to [database/README.md](../../database/README.md).

## 2026-09-02 - Analytics Reporting Expanded

- Added location, device and outbound-action signals to daily reporting, Pages, enquiry context and retained visitor timelines without treating social clicks as enquiries.
- Extended protected report shapes, SQL and focused checks while preserving owner-only access. Current data meanings belong to the [analytics system guide](../reference/SYSTEM.md#analytics-and-data-meaning).

## 2026-09-02 - Sample Articles Removed

- Removed the ant and dinosaur sample publications and their templates/presentations; their former URLs used the ordinary Not Found boundary.
- The generic sample/presentation capability remained temporarily, then was retired on 9 September as recorded above.

## 2026-09-02 - Self-Critical Perfectionism Article First Published

- Added the supplied article with 17 references and an optional metadata-title override so the concise search title could differ from the visible headline.
- Added a page-specific reading treatment later that day. The 9 September republication replaced the content/reference set and returned the body to standard Markdown.

## 2026-09-02 - Article Publishing Language Standardised

- Standardised the domain on article terminology across source, routes, types and documentation, with `/articles` and `/articles/:slug` as the public route contract.
- Aligned collection/article structured data, navigation, analytics, prerendering and sitemap handling. Breadcrumb hierarchy was subsequently corrected on 9 September; [article publishing](../guidance/ARTICLES.md#implementing-and-publishing) describes the current contract.

## 2026-09-01 - Local Article Editor Added

- Added development-only `/article-editor` for existing Markdown bodies and structured reference fields, supporting reference addition, removal and alphabetical ordering.
- Restricted saving to the selected article's body/reference template through a localhost-only Vite endpoint. Metadata stayed source-only and the editor was excluded from Production; [article publishing](../guidance/ARTICLES.md#implementing-and-publishing) owns editing boundaries.

## 2026-09-01 - Article Body And Reference Model Established

- Separated typed per-article body/reference modules from the lightweight publication manifest and pairing registry, making references structured content with one renderer.
- Established a dedicated centred reading composition below ArticleHero. Reference handling evolved that day from numbered Markdown entries to an unnumbered hanging-indent ledger with visible source URLs, with APA 7 as the editorial convention.
- Current content structure and reference rules belong to [article publishing](../guidance/ARTICLES.md#implementing-and-publishing) and [article writing](../guidance/ARTICLES.md#writing-an-article).

## 2026-09-01 - Shared Hero And Naming Contracts Promoted

- Established the `site-*` public CSS namespace, role-based component names and owned token prefixes while leaving feature-local styles outside the public API.
- Promoted `.site-hero`, its eyebrow/statement roles and ArticleHero after checking consumers; consolidated shared frame/foreground roles while retaining page-owned composition. Standardised the supported surface as `.site-hero-surface` and moved promoted source/specimens out of the legacy register.
- Current naming and reuse authority belong to [design governance](../guidance/DESIGN.md).

## 2026-09-01 - Article Publishing Foundation Strengthened

- Separated lightweight metadata from article bodies and lazy-loaded public article pages in the browser while preserving complete synchronous build-time rendering.
- Validated required metadata, ordered real dates, matching bodies and sitemap modification dates, with focused script/browser coverage. The then-supported custom-presentation field was removed on 9 September; [article publishing](../guidance/ARTICLES.md#implementing-and-publishing) owns today's schema.

## 2026-09-01 - Private Analytics Visual Boundary Clarified

- Closed `DEBT-41` without a source change after the owner clarified that dashboard CSS and visual direction could be independent without requiring separate browser, bundle or stylesheet architecture.
- Updated [AGENTS.md](../../AGENTS.md) so sharing global styles or generic foundations alone did not constitute dashboard debt.

## 2026-10-17 - Site Palette Promoted

- At the owner's direction, every public-site colour became a promoted foundation token, and colour literals were removed from public page and component CSS. Translucent uses derive from `--name-rgb` channel tokens, so each hue has one source of truth while consumers own opacity.
- The owner authorized consolidating colours the eye cannot tell apart: 138 distinct public colours became one palette. Merges were accepted at roughly CIEDE2000 < 2 against each colour's real backdrop, and never across gradient stops or resting/hover state pairs. `--section-dark-soft`, `--surface-strong`, `--surface-muted` and `--site-footer-bg` were withdrawn into `--cedar`, `--chalk`, `--paper` and `--site-chrome`. The owner then judged `--forest-deep`, `--forest` and `--section-dark` superfluous and withdrew all three into `--cedar-dark`, which became the single dark green for surfaces, gradient starts, shadows and strong foregrounds; dark gradients now run from `--cedar-dark` to `--cedar`. The owner also merged the identical `--site-chrome` alias into `--section-warm`, and replaced `--line`, `--field-border` and the translucent `--section-rule` with one opaque `--line` at their average, `#c5cdc3`.
- Headings use one colour site-wide: ink on light surfaces, with light heading roles on dark surfaces. [Design governance](../guidance/DESIGN.md#visual-direction) owns both rules; [palette.css](../../src/design-system/foundations/palette.css) holds the palette.
