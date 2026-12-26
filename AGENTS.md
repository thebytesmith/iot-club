# Repository Guidelines for Contributors & AI Agents

This repository is a pnpm + TypeScript monorepo (`packages/shared`, `apps/api`, `apps/web`). Follow these rules on every change.

## 1. Build & Verification Order

- **Rebuild shared first:** Whenever anything under `packages/shared/src/` changes, run:
  ```bash
  pnpm --filter @iot-club/shared build
  ```
  before running `api` or `web` typecheck/lint/tests, because consumers resolve `@iot-club/shared` via `packages/shared/dist/`.
- **Pre-PR verification gate:** Run and ensure all pass with zero errors or skipped tests:
  ```bash
  pnpm --filter @iot-club/shared build
  pnpm -r typecheck
  pnpm -r lint
  pnpm -r test
  pnpm -r build
  npx knip --reporter compact
  ```

## 2. Architecture & Schema Invariants

- **Single source of truth:** All shared Zod schemas, enums, and DTO types live in `packages/shared/src/`.
- **Strict Zod schemas:** Every `z.object(...)` in `packages/shared/src/schemas/` must use `.strict()`.
- **Zero circular imports:** Keep dependency graphs acyclic across `packages/shared/src`, `apps/api/src`, and `apps/web/src`.
- **Thin routes, modular services/components:** Keep Express routes thin (`apps/api/src/routes/`); put business logic, RBAC, transactions, and audit logging in `apps/api/src/services/`. Target `<= 400` lines per file.
- **Forbidden patterns (enforced by CI):**
  - No `TODO`, `FIXME`, `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `.skip(`, `alert(`, or TypeScript `any`.
  - No raw `#hex`, `rgb(`, `rgba(`, or `animate-bounce` in `apps/web/src/` outside `apps/web/src/styles/tokens.css` and `apps/web/src/assets/`.

## 3. Database & Legacy Document Safety

- **Schema tightening:** Whenever a Mongoose field becomes `required: true` or changes shape:
  1. Add an idempotent backfill in `apps/api/src/cli/sync-indexes.ts` (`db:sync-indexes`), and
  2. Keep `to*Dto` mappers defensive against older documents so live requests never `500`.
- **Secrets & destructive scripts:** Never commit `.env` or `.env.local`. Keep `.env` pointed at local MongoDB, pass `MONGODB_URI` inline for one-off Atlas CLI commands, and always run `pnpm --filter api db:reset-data -- --dry-run` before `--confirm`.

## 4. Coordination & High-Contention Files

- Work on short-lived feature/fix branches (`feat/<area>`, `fix/<issue>`) and rebase onto `main` before merging.
- Minimize concurrent edits to central wiring files:
  - `apps/web/src/App.tsx`
  - `apps/web/src/components/layout/app-nav-config.ts`
  - `packages/shared/src/index.ts` and `packages/shared/src/enums.ts`
  - `apps/api/src/app.ts`
- Never hand-edit `pnpm-lock.yaml`; use `pnpm install --frozen-lockfile` in CI.
