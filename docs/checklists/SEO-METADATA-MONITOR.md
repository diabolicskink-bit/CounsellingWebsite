# SEO And Metadata Monitor

This is the single manual monitor for the site's technical SEO and metadata state. It combines the former route inventory, checklist, and search-preview data without creating a scheduled review.

Update this document only when the owner explicitly directs a review. Current values can be populated from source without implying that the related behaviour has been checked.

## How To Use

- `Last checked` records the date when every item in that section received a deliberate review. Use `Not recorded` until that has happened.
- `Data` records a concrete metadata or content value. Omit it for behavioural checks such as response status, sitemap membership, redirects, generated-head parity, hydration, and not-found handling.
- `Note` is optional. Use it only for a durable exception, intentional decision, or linked `SITE-*` / `DEBT-*` gap that would otherwise be easy to lose.
- Recheck and update a section only when the owner directs it. There is no automatic or calendar-based review cadence.

## Status Labels

- `Not checked`: No applicable review is currently recorded.
- `Pass`: The condition was checked and was acceptable at the recorded section review.
- `Partial`: The condition was checked, but an accepted or separately tracked gap remains.
- `Fail`: The condition was checked and needs action.
- `N/A`: The condition does not apply.

## Review Standard

Use the relevant combination of metadata source, generated HTML, served route response, hydrated browser head, crawl artifacts, social asset response, redirect response, and not-found response. A concrete gap belongs in `SITE-*` when it is visitor-facing or `DEBT-*` when it concerns technical or maintainability pressure.

## Global Metadata

- **Last checked:** `Not recorded`

- `Not checked` Build prerendering generates metadata artifacts for every intended public route.

- `Not checked` The route metadata source contains every intended public route and no development or test routes.

- `Not checked` The generated sitemap includes only intended indexable public pages.

- `Not checked` The generated robots policy is intentional and points at the generated sitemap.
  - **Data:** `robots.txt` allows crawling and references `https://vivecounselling.com.au/sitemap.xml`; public content routes have no route-level robots directive; not-found output uses `noindex, nofollow`.

- `Not checked` Canonical metadata uses the intended public origin consistently.
  - **Data:** `https://vivecounselling.com.au` by default; `SITE_URL` supports an intentional alternate environment.

- `Not checked` Canonical and social URL values are absolute where required.

- `Not checked` Site identity metadata consistently names the practice.
  - **Data:** `Vive Counselling`

- `Not checked` Site HTML includes the intended language and viewport metadata.
  - **Data:** `lang="en"`; viewport `width=device-width, initial-scale=1.0`.

- `Not checked` Theme, favicon, touch-icon, and device-icon metadata use the configured public values without advertising the site as an installable web app.
  - **Data:** Theme colour `#234b3d`; `/favicon.ico`; `/favicon.svg`; `/icon-192.png`; `/icon-512.png`; `/apple-touch-icon.png`; no web app manifest.

- `Pass` The shared social image exists at the configured path and is publicly served.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`

- `Pass` Shared social image dimensions and alt metadata match expectations.
  - **Data:** `1200x630`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Partial` Structured data is valid in shape and aligned with confirmed public claims.
  - **Data:** Home emits linked `WebSite`, `Organization`, `Person`, and `Service` entities; Working with Joel emits `ProfilePage` and the credential-bearing `Person`; Inclusion emits `WebPage` with a `BreadcrumbList`; each specialist route emits `WebPage`, a route-specific `Service` and a `BreadcrumbList` beneath Inclusion; Crisis Support emits `MedicalWebPage` with visible review, modification, author and publisher details plus `BreadcrumbList`; articles emit an Articles `BreadcrumbList`. No route emits `FAQPage` data.
  - **Note:** `WebSite` names the site `Vive Counselling` with the alternate `Vive Counselling Australia`, because other practices abroad share the name and Google showed the domain instead of a site name. `Organization` carries the owner-approved public locality (Perth, WA, AU) only; a street address and address-dependent `LocalBusiness` data remain intentionally absent. `Organization.sameAs` links the owner-confirmed Google Business Profile by its Knowledge Graph search URL (`kgmid=/g/11nr10kyv1`), without the share link's browser tracking parameters.

- `Partial` Hydrated client-side navigation keeps the complete runtime head aligned with the current route.
  - **Note:** Runtime canonical, Open Graph, Twitter, and robots metadata ownership remains tracked under `DEBT-27`.

## `/` - Home

- **Last checked:** `2026-07-08`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Online Counselling and Therapy Across Australia`

- `Pass` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Online Counselling & Therapy in Australia | Vive Counselling`

- `Pass` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Online counselling for individuals and couples across Australia. Support with anxiety, depression, trauma and relationships. Kink, ENM and LGBTQIA+ inclusive.`

- `Pass` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/`

- `Pass` Canonical public URL returns a `200` response.

- `Pass` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Pass` Sitemap output includes this route exactly once.

- `Pass` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Pass` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with current public claims.
  - **Data:** A linked graph containing `WebSite`, `Organization`, `Person`, and the umbrella counselling `Service`, including online enquiry and the AUD 120 individual and AUD 150 couples 50-minute session offers.

- `Pass` Generated initial HTML/head metadata matches expected route metadata.

- `Partial` Hydrated and client-side navigation metadata remains correct.

- `Pass` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/working-with-joel` - Working with Joel

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Joel Griffiths, Psychodynamic Counsellor`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Joel Griffiths, Psychodynamic Counsellor | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Meet Joel Griffiths, an ACA-registered counsellor in Perth working online across Australia, and read about his psychodynamic, attachment-informed approach.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/working-with-joel`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/working-with-joel`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with current public claims.
  - **Data:** `ProfilePage` whose `mainEntity` is the site-wide `Person` for Joel Griffiths, including the confirmed Edith Cowan University qualification and ACA Level 1 credential details.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/inclusive-counselling` - Inclusive Counselling

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Inclusive counselling`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Kink, ENM and LGBTQIA+ Inclusive Counselling | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Online counselling across Australia with a counsellor from Perth's kink and non-monogamy communities. You won't need to leave parts of your life out.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/inclusive-counselling`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/inclusive-counselling`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with visible page content.
  - **Data:** `WebPage` with a `BreadcrumbList`: `Home › Inclusive counselling`.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/kink-bdsm-counselling` - Kink And BDSM

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Kink and BDSM-aware counselling and therapy`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `BDSM & Kink-Aware Counselling Online | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Regular therapy for kinky people: online kink-aware counselling across Australia with a counsellor who is part of Perth's kink community.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/kink-bdsm-counselling`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/kink-bdsm-counselling`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with current public claims.
  - **Data:** `WebPage` whose `mainEntity` is the route-specific kink- and BDSM-aware `Service`, with a `BreadcrumbList`: `Home › Inclusive counselling › Kink & BDSM-aware counselling`.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/polyamory-enm-counselling` - ENM And Polyamory

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Polyamory and ethical non-monogamy counselling and therapy`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Polyamory & ENM Counselling Online | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Online counselling for polyamory, open relationships and ethical non-monogamy across Australia. For individuals, couples and polycules, without taking sides.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/polyamory-enm-counselling`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/polyamory-enm-counselling`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with current public claims.
  - **Data:** `WebPage` whose `mainEntity` is the route-specific polyamory, open-relationships, and ENM `Service`, with a `BreadcrumbList`: `Home › Inclusive counselling › ENM & polyamory counselling`.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/lgbtqia-affirming-counselling` - LGBTQIA+

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `LGBTQIA+ affirming counselling and therapy`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `LGBTQIA+ Affirming Counselling | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `LGBTQIA+ affirming online counselling across Australia. Talk about anxiety, relationships, sexuality or gender without having to justify who you are.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/lgbtqia-affirming-counselling`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/lgbtqia-affirming-counselling`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with current public claims.
  - **Data:** `WebPage` whose `mainEntity` is the route-specific LGBTQIA+ affirming `Service`, with a `BreadcrumbList`: `Home › Inclusive counselling › LGBTQIA+ affirming counselling`.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/contact` - Contact And Fees

- **Last checked:** `Not recorded`

- `Not checked` The first-response H1 is present and matches the route purpose.
  - **Data:** `Contact and fees`

- `Not checked` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Counselling Fees & Contact | Vive Counselling`

- `Not checked` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `50-minute online counselling sessions at $120 for individuals and $150 for couples. Ask a question or request a free 15-minute consultation with Joel.`

- `Not checked` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/contact`

- `Not checked` Canonical public URL returns a `200` response.

- `Not checked` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive; indexable.

- `Not checked` Sitemap output includes this route exactly once.

- `Not checked` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/contact`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Not checked` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Not checked` Structured data is valid and aligned with visible page content.
  - **Data:** `FAQPage` generated from the visible Contact and Fees questions.

- `Not checked` Generated initial HTML/head metadata matches expected route metadata.

- `Not checked` Hydrated and client-side navigation metadata remains correct.

- `Not checked` Search and social wording avoids misleading therapeutic claims, overpromising outcomes, and pathologising language.

## `/crisis-support` - Crisis Support

- **Last checked:** `2026-08-31`

- `Pass` The first-response H1 is present and matches the route purpose.
  - **Data:** `Australian urgent mental health support services.`

- `Pass` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Crisis Support Numbers in Australia | Vive Counselling`

- `Pass` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `Call 000 for immediate danger. Find 24/7 Australian crisis lines and state or territory urgent mental health services, with official contact details.`

- `Pass` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/crisis-support`

- `Pass` Canonical public URL returns a `200` response.

- `Pass` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive or `X-Robots-Tag`; indexable.

- `Pass` Sitemap output includes this route exactly once with an accurate significant-change date.
  - **Data:** `<lastmod>2026-08-31</lastmod>`

- `Pass` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/crisis-support`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Partial` The configured social image and alt metadata are valid but use the shared practice preview rather than a Crisis Support-specific asset.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `Pass` Structured data is valid and aligned with visible page content.
  - **Data:** `MedicalWebPage` with `dateModified`, `lastReviewed`, Vive Counselling author and publisher references, and a `BreadcrumbList`.

- `Pass` Generated initial HTML/head metadata matches expected route metadata and contains the complete Crisis Support content.

- `Partial` Hydrated and client-side navigation metadata remains correct for title and description.
  - **Note:** Runtime canonical, Open Graph, Twitter, and robots metadata ownership remains tracked under `DEBT-27`.

- `Pass` Search and social wording is factual, distinguishes crisis support from public mental health assessment, cites official sources, and avoids therapeutic claims or promised outcomes.

## `/privacy-policy` - Privacy Policy

- **Last checked:** `2026-09-01`

- `Pass` The first-response H1 is present and matches the route purpose.
  - **Data:** `Privacy policy.`

- `Pass` Page title is non-empty, unique among public routes, and accurate to the route purpose.
  - **Data:** `Privacy Policy | Vive Counselling`

- `Pass` Meta description is present, human-readable, and matches visible page content.
  - **Data:** `How Vive Counselling handles personal information from website visits, enquiries and counselling, including access, correction and privacy complaints.`

- `Pass` Canonical URL resolves to this route on the intended public origin.
  - **Data:** `https://vivecounselling.com.au/privacy-policy`

- `Pass` Canonical public URL returns a `200` response.

- `Pass` Indexability is not blocked by robots metadata or response headers.
  - **Data:** No route-level robots directive or `X-Robots-Tag`; indexable.

- `Pass` Sitemap output includes this route exactly once with an accurate significant-change date.
  - **Data:** `<lastmod>2026-09-01</lastmod>`

- `Pass` Open Graph and Twitter metadata are complete and aligned with the route.
  - **Data:** `og:title` / `twitter:title` use the page title; `og:description` / `twitter:description` use the meta description; `og:url` is `https://vivecounselling.com.au/privacy-policy`; `og:type` is `website`; `twitter:card` is `summary_large_image`.

- `Pass` The configured social image and alt metadata are appropriate for the route.
  - **Data:** `https://vivecounselling.com.au/og-vive-counselling.png`; `Vive Counselling social preview card featuring Joel Griffiths.`

- `N/A` No route-specific structured data is needed for the page.
  - **Note:** Google does not support a Privacy Policy rich-result type; adding generic markup would not create a search feature worth maintaining for this route.

- `Pass` Generated initial HTML/head metadata matches expected route metadata and contains the complete policy content.

- `Partial` Hydrated and client-side navigation metadata remains correct for title and description.
  - **Note:** Runtime canonical, Open Graph, Twitter, and robots metadata ownership remains tracked under `DEBT-27`.

- `Pass` Search and social wording accurately describes the policy without adding counselling keywords or claims unrelated to the route.

## Redirects

- **Last checked:** `Not recorded`

- `Not checked` `/about` returns the intended one-hop permanent redirect to `/working-with-joel`.

- `Not checked` `/about` is excluded as a standalone sitemap URL and does not expose stale standalone canonical metadata.

- `Not checked` `/fees` returns the intended one-hop permanent redirect to `/contact`.

- `Not checked` `/fees` is excluded as a standalone sitemap URL and does not expose stale standalone canonical metadata.

- `Not checked` `/inclusion` returns the intended one-hop permanent redirect to `/inclusive-counselling`.
  - **Note:** `/inclusion` was the former indexed Inclusion Hub URL; preserve this redirect when route configuration changes.

- `Not checked` `/inclusion` is excluded as a standalone sitemap URL and does not expose stale standalone canonical metadata.

## Not-Found Behaviour

- **Last checked:** `Not recorded`

- `Not checked` Unknown public URLs return the intended not-found response state.

- `Not checked` Unknown public URLs and the generated fallback use the intended robots policy.
  - **Data:** `noindex, nofollow`

- `Not checked` Generated fallback metadata does not present a missing URL as a normal canonical public page.

- `Not checked` Not-found title, description, and H1 identify the missing-page state.
  - **Data:** Title `Page not found | Vive Counselling`; no route description; H1 `That page isn't here.`

- `Not checked` Former unindexed nested Inclusion topic URLs continue to use not-found behaviour rather than redirects.
  - **Note:** The former `/inclusion/kink-bdsm`, `/inclusion/enm-polyamory`, and `/inclusion/lgbtqia` routes were not indexed and intentionally do not redirect to the current flat URLs.
