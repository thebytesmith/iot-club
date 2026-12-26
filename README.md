# IoT Club Platform

Full-stack web application and REST API for the IoT Club (School of Instrumentation, DAVV): public portal, dedicated flagship event landing page (`/events/hack-the-things`), membership applications, events with UPI payment verification and QR attendance, points leaderboard and badges, IoT projects, hackathons with weighted rubric judging, and announcements.

## Monorepo Layout

```text
.
├── apps/
│   ├── api/             # Express 4 + Mongoose 9 REST API (/api/v1)
│   └── web/             # React 19 + Vite + Tailwind CSS v4 SPA & Playwright E2E
├── packages/
│   └── shared/          # Shared Zod 4 schemas, enums, DTO types, date/error helpers
├── docs/                # Architecture, API, security, testing, deployment, contributing
├── .github/workflows/   # CI pipeline (guardrails, typecheck, lint, test, build)
└── .env.example         # Root environment template
```

## Prerequisites

- **Node.js** `>= 20.0.0`
- **pnpm** `12.x` (`packageManager: pnpm@12.29.0`)
- **MongoDB:** MongoDB Atlas (free tier) or local MongoDB Replica Set (`rs0`)

## Local Setup

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Create `.env` from template:**
   ```bash
   cp .env.example .env
   ```
   Fill in required secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`, Cloudinary credentials, etc.) as documented in [.env.example](.env.example).
3. **Start local MongoDB (port `27018`, skip if using MongoDB Atlas):**
   ```bash
   pnpm db:up
   ```
4. **Sync database indexes and create the initial admin user (empty DB only):**
   ```bash
   pnpm --filter api db:sync-indexes
   pnpm --filter api bootstrap:admin
   ```
5. **Start API (`:4000`) and Web (`:5173`) dev servers:**
   ```bash
   pnpm dev
   ```

## Scripts

| Command | Scope | Description |
| :--- | :--- | :--- |
| `pnpm dev` | `api` + `web` | Start API and Vite dev servers in parallel |
| `pnpm build` | All workspaces | Build `@iot-club/shared`, `api`, and `web` |
| `pnpm typecheck` | All workspaces | Run `tsc --noEmit` across all packages |
| `pnpm lint` | All workspaces | Run ESLint across all packages |
| `pnpm test` | All workspaces | Run Vitest suites across `shared`, `api`, and `web` |
| `pnpm format:check` | All workspaces | Check Prettier formatting |
| `pnpm db:up` / `pnpm db:down` | Root | Start/stop local Podman MongoDB 8 (`rs0`) |
| `pnpm --filter api db:sync-indexes` | `api` | Sync Mongoose 9 indexes across all models (plus legacy event backfill) |
| `pnpm --filter api bootstrap:admin` | `api` | One-time initial admin user creation |
| `pnpm --filter api db:reset-data -- --dry-run` | `api` | Preview non-user/non-whitelist collections to clear |
| `pnpm --filter api db:reset-data -- --confirm` | `api` | Delete all data except `users` and `whitelistedemails` |
| `pnpm --filter web test:e2e` | `web` | Run Playwright E2E suite headless (`1440×900` & `375×812`) |
| `pnpm --filter web test:e2e:headed` | `web` | Run Playwright E2E suite in headed Chromium |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): System diagram, workspace boundaries, and core flows
- [API Reference](docs/API.md): `/api/v1` endpoint inventory, auth guards, and envelopes
- [Security](docs/SECURITY.md): JWT/session policy, organizer-vs-participant RBAC, and sanitization
- [Testing](docs/TESTING.md): Vitest suites and isolated Playwright E2E harness
- [Contributing](docs/CONTRIBUTING.md): Local workflow, commit conventions, and pre-PR checks
