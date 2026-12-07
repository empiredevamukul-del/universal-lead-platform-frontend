# Universal Lead Platform — Frontend

React single-page application for the **Universal Lead Management Platform**, an India-first, multi-tenant lead management SaaS. Users register, create or join workspaces, manage teams, and track leads through configurable pipelines.

This repository contains the **frontend only**. It expects the Spring Boot backend to be running on `http://localhost:8080`.

---

## Table of contents

- [Tech stack](#tech-stack)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Available scripts](#available-scripts)
- [Application routes](#application-routes)
- [Roles and permissions](#roles-and-permissions)
- [API integration](#api-integration)
- [Testing](#testing)
- [Build for production](#build-for-production)
- [Docker](#docker)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Related documentation](#related-documentation)

---

## Tech stack

| Area | Technologies |
| --- | --- |
| Framework | React 19, TypeScript 5.9 |
| Build tool | Vite 7 |
| UI | Material UI (MUI) 7, Emotion |
| Data fetching | TanStack Query 5 |
| Routing | React Router 7 |
| Forms & validation | React Hook Form 7, Zod 4 |
| Unit testing | Vitest 4, Testing Library, jsdom |
| End-to-end testing | Playwright 1.65 |
| Linting | ESLint 9, typescript-eslint |
| Container | Docker (Nginx for static hosting) |

---

## Features

- Email/password **registration and login**.
- **Session-based authentication** using secure, HttpOnly cookies (no JWT in browser storage).
- **CSRF protection** — mutating requests send the `X-XSRF-TOKEN` header.
- **Multi-tenant workspaces** — create workspaces and switch between them.
- **Team management** — invite members and manage roles.
- **Leads** — list, search, filter, create, update, change stage, assign, and delete.
- **Configurable pipelines** — pipelines and stages fetched from the backend.
- **Lead activity history**.
- **Audit log** for tenant-sensitive actions (admin and above).
- **Route guards** for protected and public-only pages.
- Responsive layout with a collapsible navigation drawer.

---

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | **>= 20.19** (22 LTS recommended) | Check with `node --version` |
| npm | Bundled with Node.js | Uses `package-lock.json` |
| Spring Boot backend | Running on `http://localhost:8080` | Required for live API calls |
| PostgreSQL 16 | Via Docker or local install | Required by the backend |
| Playwright browsers | Optional | Only needed for E2E tests |

> The dev server proxies `/api` and `/actuator` to `http://localhost:8080`. Without a running backend, the app loads but most data requests fail. Unit tests and Playwright tests do **not** require the backend because they stub the API.

---

## Quick start

### 1. Clone and install dependencies

```bash
npm ci
```

Use `npm install` if you are intentionally updating dependencies.

### 2. Start the backend

Start PostgreSQL and the Spring Boot backend from the backend project, following its README. The frontend expects:

- Backend API: `http://localhost:8080`
- Health check: `http://localhost:8080/actuator/health`
- Swagger UI: `http://localhost:8080/api/v1/swagger-ui.html`

### 3. Start the frontend dev server

```bash
npm run dev
```

Open **http://localhost:5173**.

The app redirects unauthenticated users to `/login`. From there you can register a new account, then create or join a workspace.

> **Windows PowerShell note:** if `npm` is blocked by the execution policy, use `npm.cmd run dev` or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

### 4. Stop the dev server

Press `Ctrl+C` in the terminal running Vite.

---

## Available scripts

Run these from the project root (`universal-lead-platform-frontend`).

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server on port **5173**, bound to all interfaces |
| `npm run build` | Type-check with `tsc --noEmit`, then build production assets into `dist/` |
| `npm run preview` | Serve the production build locally on port **4173** (Vite default) |
| `npm run lint` | Run ESLint over the repository |
| `npm run typecheck` | Run the TypeScript compiler without emitting files |
| `npm test` | Run Vitest unit tests once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright end-to-end tests |

Install Playwright browsers once before running E2E tests:

```bash
npx playwright install chromium
```

---

## Application routes

| Route | Access | Description |
| --- | --- | --- |
| `/` | Any | Redirects to `/workspaces` |
| `/login` | Public only | Login page; redirects authenticated users to `/workspaces` |
| `/register` | Public only | Account registration |
| `/workspaces` | Authenticated | List, create, and switch workspaces |
| `/team` | Authenticated + active workspace | Team members and invitations |
| `/leads` | Authenticated + active workspace | Lead list, search, and filters |
| `/leads/:leadId` | Authenticated + active workspace | Lead detail and activity history |
| `/audit` | Admin or Owner | Audit event log |
| `/invitations/accept?token=…` | Public preview; login required to accept | Accept a workspace invitation |
| `*` | Any | Redirects to `/workspaces` |

### Invitation flow

1. An **Owner** or **Admin** invites a registered user from the **Team** page. The backend returns the invitation token exactly once.
2. The inviter copies the generated link from the success banner:
   `${origin}/invitations/accept?token=<token>`
3. The invitee opens the link. The page previews the workspace, invited email, role and expiry **without requiring a login**.
4. If the invitee is not signed in, they are prompted to log in or create an account. The invitation link is preserved through login and registration, so they return to the same page.
5. Accepting calls `POST /api/v1/invitations/<token>/accept`, then `POST /api/v1/workspaces/<tenantId>/switch` so the newly joined workspace becomes active.
6. If the switch fails, the membership is still accepted; the page keeps the user on the invitation screen with a link to **Workspaces** so they can switch manually.

Handled errors: `422 USER_NOT_REGISTERED` (create an account first), `403 INVITATION_EMAIL_MISMATCH` (log in with the invited email), `404 INVITATION_NOT_FOUND` (invalid or expired link), `409 ALREADY_A_MEMBER`, and CSRF `403` (the API client fetches a fresh token and retries once). There are no pending-invitation, resend or revoke endpoints, and the backend does not send invitation emails.

---

## Roles and permissions

Roles are ranked from highest to lowest. UI checks are for usability only; the backend enforces authorization.

| Role | Rank | Capabilities in the UI |
| --- | --- | --- |
| `OWNER` | 4 | Full access, including team, leads, audit, and workspace management |
| `ADMIN` | 3 | Team management, lead deletion, audit log |
| `MANAGER` | 2 | Create/update/assign leads |
| `EMPLOYEE` | 1 | Read and create leads; update leads they own |

Permission helpers live in [`src/lib/permissions.ts`](src/lib/permissions.ts).

---

## API integration

- All API calls are under **`/api/v1`**. The base path is defined in [`src/lib/api/client.ts`](src/lib/api/client.ts) and proxied by Vite to `http://localhost:8080`.
- Requests include cookies via `credentials: 'include'`.
- Mutating requests (`POST`, `PATCH`, `DELETE`) first fetch a CSRF token from `/api/v1/auth/csrf` and send it in the `X-XSRF-TOKEN` header. The token is also read from the `XSRF-TOKEN` cookie when present.
- API errors use an envelope parsed into `ApiError` (`status`, `code`, `fieldErrors`) for consistent error display.

| Module | File | Endpoints |
| --- | --- | --- |
| Auth | `src/lib/api/auth.ts` | `/auth/session`, `/auth/csrf`, `/auth/login`, `/auth/register`, `/auth/logout` |
| Workspaces | `src/lib/api/workspaces.ts` | `/workspaces`, `/workspaces/:id/switch` |
| Members | `src/lib/api/members.ts` | `/members`, `/invitations/:token`, `/invitations/:token/accept` |
| Pipelines | `src/lib/api/pipelines.ts` | `/pipelines`, `/pipelines/:id/stages` |
| Leads | `src/lib/api/leads.ts` | `/leads`, `/leads/:id`, `/leads/:id/stage`, `/leads/:id/assign`, `/leads/:id/activities` |
| Audit | `src/lib/api/audit.ts` | `/audit-events` |

### Backend availability

- Backend repository: sibling project `universal-lead-platform-backend` (or `universal-lead-platform/backend`).
- CORS is not needed in development because Vite proxies the API. In Docker, Nginx proxies `/api/` and `/actuator/` to the `backend` service.

---

## Testing

### Unit and component tests (Vitest + Testing Library)

```bash
npm test          # single run
npm run test:watch
```

- Configuration: [`vite.config.ts`](vite.config.ts) under the `test` key.
- Environment: `jsdom`.
- Includes: `src/**/*.test.{ts,tsx}`.
- Setup file: [`src/test/setup.ts`](src/test/setup.ts).
- Global fetch mocking helpers: [`src/test/fetchMock.ts`](src/test/fetchMock.ts).

Run a single test file:

```bash
npx vitest run src/features/leads/LeadsPage.test.tsx
```

### End-to-end tests (Playwright)

```bash
npx playwright install chromium
npm run test:e2e
```

- Config: [`playwright.config.ts`](playwright.config.ts).
- Tests live in `e2e/`.
- Playwright automatically starts the dev server on port **5173** (or reuses an existing one).
- Projects: **chromium** and **mobile-chromium** (Pixel 7).
- E2E tests stub the API with `page.route`, so no backend is required.

Run in headed or debug mode:

```bash
npx playwright test --headed
npx playwright test --debug
npx playwright test --project=chromium
```

HTML report (after a run):

```bash
npx playwright show-report
```

---

## Build for production

```bash
npm run build
```

This runs TypeScript type-checking first, then outputs static assets to `dist/`.

Preview the production build locally:

```bash
npm run preview
```

### Static hosting

`dist/` can be served by any static host. For single-page-app routing, configure the host to fall back to `index.html` for unknown paths. The included [`nginx.conf`](nginx.conf) does this with `try_files $uri $uri/ /index.html`.

---

## Docker

The included [`Dockerfile`](Dockerfile) builds the app with Node 22 and serves it with Nginx 1.27:

```bash
docker build -t ulp-frontend .
docker run --rm -p 5173:80 ulp-frontend
```

Open **http://localhost:5173**.

When running through the full project Docker Compose stack, the `frontend` service is exposed on port **5173 → 80** and proxies `/api/` and `/actuator/` to a service named `backend` on port `8080`.

> A standalone container needs a reachable `backend` hostname. For local full-stack development, use the parent project's `infra/docker-compose.yml` instead, which starts PostgreSQL, the backend, and the frontend together.

---

## Project structure

```text
.
├── e2e/                      Playwright end-to-end tests
│   └── lead-platform.spec.ts
├── src/
│   ├── app/                  App wiring: routes, auth provider, query provider
│   │   ├── App.tsx
│   │   ├── AuthProvider.tsx
│   │   ├── QueryProvider.tsx
│   │   └── authContext.ts
│   ├── components/           Shared layout and state views
│   │   ├── AppShell.tsx
│   │   └── StateViews.tsx
│   ├── features/             Feature pages and their tests
│   │   ├── audit/
│   │   ├── auth/
│   │   ├── leads/
│   │   ├── team/
│   │   └── workspaces/
│   ├── lib/
│   │   ├── api/              Typed API client and per-resource modules
│   │   ├── permissions.ts    Role/permission helpers
│   │   ├── queryKeys.ts      TanStack Query keys
│   │   └── validation.ts     Zod schemas
│   ├── test/                 Test setup and fetch mock helpers
│   ├── main.tsx              App entry point and MUI theme
│   └── styles.css
├── Dockerfile
├── nginx.conf
├── playwright.config.ts
├── vite.config.ts
├── tsconfig.json
├── eslint.config.js
├── package.json
└── index.html
```

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `npm` cannot be loaded because running scripts is disabled (PowerShell) | Use `npm.cmd`, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| App loads but API calls fail or return 404 | Ensure the backend is running on `http://localhost:8080`; Vite proxies `/api` there |
| Login fails with a CSRF error | Confirm cookies are enabled and the backend is issuing the `XSRF-TOKEN` cookie |
| Port 5173 already in use | Stop the running dev server or start Vite on another port: `npm run dev -- --port 5174` |
| Playwright cannot find a browser | Run `npx playwright install chromium` |
| Type errors on build | Run `npm run typecheck` to see the full list; fix before building |
| Lint fails on unused variables | The config enforces `noUnusedLocals`/`noUnusedParameters`; remove or use them |
| Cached/stale data after a code change | Restart the dev server; TanStack Query caches persist for the browser session |

---

## Related documentation

- Backend setup and API details: sibling backend project's `README.md` (or the parent repository's `backend/README.md`).
- Product, architecture, database, and security documents: parent repository `docs/` folder.
- API schema: Swagger UI at `http://localhost:8080/api/v1/swagger-ui.html` when the backend is running.
