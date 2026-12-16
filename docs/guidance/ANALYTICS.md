# Private Analytics

Use this guide for the private dashboard and reporting. [AGENTS.md](../../AGENTS.md) owns permissions. [SYSTEM.md](../reference/SYSTEM.md#analytics-and-data-meaning) explains collection, report meanings, privacy and source ownership.

## Product Boundary

- Treat the entire private analytics surface—`/analytics`, every route beneath it, and its reporting UI—as an owner-only internal product surface, not as part of the public site's visual identity or design system. Do not broaden this surface into a multi-user administration product, generalized dashboard framework, or reusable public-site pattern unless the current task explicitly requests that scope.
- Keep analytics visually independent in direction: the dashboard does not need to look or feel like the public website and may own its CSS, visual tokens, assets, and UI components. This does not require a separate browser entry, isolated bundles, or zero shared global styles or generic foundations. Do not change public presentation merely to accommodate analytics, promote analytics presentation as public design-system API, or use either surface as the default visual direction for the other unless the current task requests it. Nonvisual types, data contracts, domain utilities, and public tracking infrastructure may also be shared when they represent a genuine functional boundary.

- For private analytics, skip accessibility work for visual impairments—including audits, tests and recommendations—unless explicitly requested. This overrides general accessibility guidance and skill defaults. Preserve existing support.

## Local Verification

- Routine browser testing of `/analytics` and its subroutes belongs to the owner. Perform focused dashboard browser checks when explicitly requested or when the Preview exception below applies. There is no local analytics database.
- Use focused local source, type, unit or mocked checks where useful. Prioritize report/data correctness, migrations, API contracts, authentication/privacy boundaries and concrete regressions. Avoid routine dashboard browser assertions, speculative coverage and broad test runs. Local checks do not verify deployed data behaviour.

This policy takes precedence over general browser-review guidance, including skill defaults.

## Preview Verification

- For substantial analytics work, identify the specific question that needs a deployed Preview before using the [working-branch exception](../../AGENTS.md#git-and-release-workflow). For example, a local handler test cannot establish whether deployed middleware protects a new reporting route. The absence of a local database alone does not justify pushing routine changes.
- Follow the [shared Preview procedure](VERIFICATION.md#vercel-preview). Use Preview data as needed to check reports and exercise changes such as excluding and restoring an enquiry. Limit browser checks to the identified gap or the owner's request.
- Link to the relevant dashboard route. For a journey requiring a private identifier, link to the parent report and describe how to open the journey. Report any checks left to the owner, including when no Preview was needed.

## Public Tracking And Privacy

- Public tracking and shared privacy boundaries are separate from dashboard browser testing: verify changes to collection, attribution or private-route tracking exclusion where affected. Use focused non-browser analytics checks such as `npm run test:analytics` when relevant; `npm run qa:analytics` includes browser scenarios and is not the default for dashboard work. Keep routine private-dashboard cases out of public-site QA.
