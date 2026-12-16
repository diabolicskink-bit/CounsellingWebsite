# Verification

Use this guide to choose checks, design useful tests and inspect rendered behaviour. [AGENTS.md](../../AGENTS.md) owns task authorization and Git permissions. [Analytics](ANALYTICS.md) owns the private-dashboard exceptions; [tests/README.md](../../tests/README.md) owns executable selections and test organisation.

## Choose Checks

- Choose the smallest set of checks that gives useful confidence in the change. Use the commands and limits in [tests/README.md](../../tests/README.md#commands); full QA suites, browser sweeps and Lighthouse audits are not routine completion requirements.
- For public visual or interaction changes, use [browser inspection](#browser-inspection) when needed. Limit it to the affected routes, states and viewports. Starting a dev server alone does not require a browser audit.
- Development-only presentation changes normally need source inspection and the smallest relevant static check. Changes to functional tools, such as article saving, still need focused checks of the affected behaviour. Do not turn those checks into a full visual, responsive or browser audit unless requested.
- Once relevant checks pass, stop. Broaden or repeat them only when a failure, subsequent change or unresolved concern justifies it. Avoid repeating checks already covered by a command that passed.
- Review the final diff. Report material changes, checks performed and any consequential verification still outstanding. Distinguish source inspection, mocked tests and local builds from evidence about deployed services.

New article publication has a specific [publication gate](ARTICLES.md#publishing-boundaries). Read that gate when publishing; it is not the default for other changes.

## Test Scope And Maintenance

- Reuse existing coverage first. Add or extend a test only when it protects a concrete, consequential failure or behavioural boundary and earns its ongoing maintenance cost. A code change does not automatically need a new test; test counts and coverage percentages are not goals.
- Prioritize enquiry delivery and failure handling, authentication/privacy, public input boundaries, data identity and deletion, report calculations and attribution, and safe article saving. Low traffic does not make these failures harmless.
- Do not lock routine copy, headings, service lists, layout, styling or documentation in place. Do not add tests merely to prove that an edit happened or removed content stays absent. Keep behavioural checks independent of exact editorial wording unless that wording is itself a required functional contract.
- Assert meaningful outcomes or narrow safety constraints. Avoid snapshots of whole pages or objects, inventories of current files, copied configuration, SQL formatting and internal call sequences. Preserve useful checks of actual database results and security boundaries.
- Prefer representative cases at the most useful test layer. Add permutations or checks at another layer only for a distinct failure risk; do not duplicate the same assertions across unit, mocked and browser tests. Keep fixtures and helpers simple and readable, without speculative frameworks or unnecessary file fragmentation.
- Update or remove obsolete tests when behaviour changes. Follow the [private analytics policy](ANALYTICS.md) for dashboard testing.

## Shared Design Changes

- Documentation-only changes require reference and link searches that confirm the active/legacy boundary remains clear.
- Production CSS or supported component implementation changes require `npm run build` unless the task explicitly excludes it. Presentation-only changes to the development workspace follow the development-only policy above.
- Production visual or interaction changes require direct inspection of affected consumers; the workspace specimen is not a substitute for consumer testing.
- Removal requires source-consumer searches plus checks proportionate to the affected behaviour.

## Vercel Preview

- Follow the [Git and release permissions](../../AGENTS.md#git-and-release-workflow). Before pushing code that needs a schema change, check the [Preview database](../../database/README.md#preview) and apply required compatible migrations. For an existing deployment, confirm any required schema is ready before testing.
- Match the deployment to the intended branch and commit. Wait for it to be ready. If the owner wants a link for their own review, provide it without adding a browser audit. Otherwise perform the requested checks and follow the [dashboard exceptions](ANALYTICS.md#preview-verification) where relevant.
- Treat the shared Preview database as a development environment. Read, create, change and clean up records as the task requires. Account for other active Previews and restore temporary changes where practical. Never use Production for development verification.
- Preview contains [imported visitor data](../../database/README.md#preview-data-import-cutoff). Keep credentials, access tokens, visitor identifiers, full referrers and raw private records out of shared links, screenshots, logs and reports.
- Preview can deliver real email. Intercept `/api/enquiry` for form checks or use a mock unless the owner explicitly requests a real send. Use synthetic enquiry details.
- Report the relevant public page or dashboard URL, the checks performed and any gaps. Distinguish deployment readiness from verified behaviour.

## Browser Inspection

For local inspection, run [`withVisualSession`](../../scripts/dev/visual-session.mjs) using ordinary Node, a persistent JavaScript session or another Node environment that can load repository Playwright. The helper launches installed Chrome and an isolated Vite development server. Keep interactions inside the callback so it can close its resources on success or failure.

For example, run this from the repository root in PowerShell and inspect the image at the printed path.

```powershell
@'
import { withVisualSession } from "./scripts/dev/visual-session.mjs";

await withVisualSession({ route: "/" }, async ({ page, pageErrors }) => {
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate(async () => { await document.fonts.ready; });
  const path = `test-results/visual-${process.pid}.png`;
  await page.screenshot({ path, animations: "disabled" });
  console.log({ path, pageErrors });
});
'@ | node --input-type=module
```

Choose the route, locator and viewport for the question. Wait for the relevant content, fonts and images. Group related interactions and viewport changes in one session. Allow animations when checking motion. Inspect the captures before claiming visual verification.

If one Node interface is unavailable, use another. For launch failures, check the underlying cause and distinguish a missing Chrome installation from a permission denial. For timeouts, check the route, locator, `consoleErrors` and `pageErrors`. Retry after correcting the cause, or use a focused Playwright test if it answers the question. Report any remaining gap. Avoid browser downloads, global permission changes and competing browser tools.

Use [local QA](../../tests/README.md#commands) for built output. For a deployed URL, use Playwright directly with `channel: "chrome"`, a fresh context and `try/finally` cleanup. Local Vite cannot establish deployed routing, API, email or database behaviour.
