# Vive Counselling

This repository contains the public counselling website, the private practice dashboard and their API. Start with [the system guide](docs/reference/SYSTEM.md) for how data moves through the application.

## Find the code

| Area | Where to start |
| --- | --- |
| Routes, navigation and metadata | [src/app/](src/app/) pairs the [route paths](src/app/routes.ts) with [React routing](src/app/App.tsx). Browser hydration starts in [main.tsx](src/main.tsx) and build-time rendering in [entry-server.tsx](src/entry-server.tsx). |
| Public website | [src/pages/](src/pages/) groups each page with its styles. [src/components/](src/components/) holds shared UI and [src/design-system/](src/design-system/) holds the supported CSS. |
| Articles | [src/content/articles/](src/content/articles/) contains the publication manifest and article text. [src/pages/articles/](src/pages/articles/) renders them. |
| Private dashboard | [src/dashboard/](src/dashboard/) groups screens by feature. Its [route list](src/dashboard/routes.ts) links each URL to its page. |
| Development tools | [src/dev/](src/dev/) contains the article editor, document viewer and design tools. [scripts/dev/](scripts/dev/) contains their Vite integrations. |
| Visitor tracking | [src/tracking/](src/tracking/) separates first-party visit recording from third-party integrations. |
| HTTP and server code | [api/](api/) contains the Vercel handlers. [src/server/](src/server/) handles enquiries, visit collection, reporting and Zanda access. [middleware.ts](middleware.ts) protects private routes. |
| Browser and server contracts | [src/shared/](src/shared/) groups request and response shapes, validation and business rules by domain. |
| Build, data and verification | [scripts/build/](scripts/build/) generates route documents. [database/](database/README.md) covers migrations and queries. [tests/](tests/README.md) lists the available checks. |

## Work on the dashboard

- [overview/](src/dashboard/overview/) combines the schedule, practice tasks and website trends.
- [client/](src/dashboard/client/) owns the client page, notes, session history and individual account. [billing/](src/dashboard/billing/) covers practice-wide invoices.
- [practice/](src/dashboard/practice/) holds Zanda loading and display helpers used by those screens.
- [reports/](src/dashboard/reports/) contains the website reports and filters. [journey/](src/dashboard/journey/) shows an individual visitor's history. Both use [visits/](src/dashboard/visits/) for visit details and enquiry outcomes.

## Run locally

Use a Node.js version that can import TypeScript directly. In PowerShell, run `npm.cmd ci` to install dependencies and `npm.cmd run dev` to start Vite. The local server includes the Zanda appointments handler, which can read live practice data when configured. The other hosted API handlers and authentication middleware are absent locally.

See [verification](tests/README.md), [the documentation map](docs/README.md) and [repository guidance](AGENTS.md).
