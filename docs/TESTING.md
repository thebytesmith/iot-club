# Testing Guide

## 1. Test Suites & Commands

| Suite | Command | Runner | Scope |
| :--- | :--- | :--- | :--- |
| All unit & integration tests | `pnpm -r test` | Vitest | Shared schemas + API integration + Web unit/component tests |
| Shared schemas | `pnpm --filter @iot-club/shared test` | Vitest | `packages/shared/src/*.test.ts` (Zod schemas, `formatDateTime`) |
| Backend API integration | `pnpm --filter api test` | Vitest + Supertest + `MongoMemoryReplSet` | 21 files (`apps/api/tests/*.test.ts`) |
| Frontend unit/component | `pnpm --filter web test` | Vitest + React Testing Library + jsdom | `apps/web/src/**/*.test.ts*` |
| End-to-End (E2E) | `pnpm --filter web test:e2e` | Playwright (`chromium`) | 5 specs (`1440×900` desktop & `375×812` mobile) |

---

## 2. Backend Integration Tests (`apps/api/tests/`)

Every test file boots an isolated `MongoMemoryReplSet` (`wiredTiger` single-node Replica Set) via `apps/api/tests/helpers/test-setup.ts`, so multi-document ACID transactions and partial unique indexes execute against real MongoDB behavior without touching dev/prod databases.

External third-party boundaries (`mediaStorage` in `apps/api/src/lib/cloudinary.ts` and `setEmailTestTransport` in `apps/api/src/services/email.service.ts`) are stubbed strictly inside the test harness so assertions inspect real payloads, headers, HTML escaping, and cleanup calls.

Covered suites:
- `p0-auth-rbac.test.ts`: Registration, login, token reuse detection, organizer-vs-participant RBAC, last-admin protection
- `p0-academic-audit.test.ts`: Immutable audit logs and admin access control
- `p0-events-registrations-attendance.test.ts`: Atomic capacity, waitlist promotion, attendance
- `admin-boundaries-qr.test.ts`: Role boundaries, `/users/lookup`, and QR check-in authorization
- `lifecycle-editing-phases.test.ts`: Draft editing and time-based lifecycle transitions
- `m09-negative-concurrency.test.ts`: Negative cases and atomic concurrency guards
- `m-batch2-fixes.test.ts`: Hackathon deadline and phase synchronization checks
- `p1-audit-fixes.test.ts`: Audit, `/users/lookup` query/limit validation, and authorization regressions
- `p1-points-projects-skills.test.ts`: Points ledger, reversals, `core` cap, project gallery
- `p2-hackathons-comms-qr.test.ts`: Hackathon teams, judge COI, announcements, QR check-in
- `project-team-management.test.ts`: Project join requests and leader invites
- `p4-media-uploads.test.ts`: Magic-byte/size checks, Cloudinary cleanup & rollback
- `home-config.test.ts`: Home page config RBAC and logo/media uploads
- `membership-applications.test.ts`: Application submission, approval, registration
- `email-csv.test.ts`: Brevo REST payload/headers, HTML escaping, trigger allowlist, CSV RBAC & formula injection
- `security-hardening.test.ts`: `HS256` pinning, purpose-scoped token rejection, SVG/spoofed-PNG logo rejection, `/change-password` rate limiting
- `event-payments-slug.test.ts`: Event payment QR, 12-digit UPI Reference Number, screenshot verification, and slug lookup
- `hackathon-payments.test.ts`: Hackathon paid team registration, duplicate 12-digit UPI Reference Number `409`, `registrationOpensAt` gate `403`, paginated payment queue, status transitions with audit logs, and CSV export
- `events-extended-fields.test.ts`: Extended event fields, registration windows, and confirmation emails
- `events-structured-fields.test.ts`: Structured event fields and visibility gating
- `hackathons-projects-extended.test.ts`: Required hackathon `track`, `projectType`, `needsPowerSocket`, track-scoped judging, paid screenshot requirements, and project IoT fields

---

## 3. Playwright E2E Harness (`apps/web/e2e/`)

- **Isolated Server (`apps/api/tests/e2e-server.ts`):**
  - Runs on `http://localhost:4100` backed by an isolated `MongoMemoryReplSet` (`iot_club_e2e`).
  - Stubs Cloudinary (`/__e2e__/media/:id.png`) and Brevo email capture (`/__e2e__/emails`) strictly inside the E2E harness, and exposes `/__e2e__/reset` and `/__e2e__/seed-user` for deterministic per-test cleanup.
- **Web Server (`apps/web/playwright.config.ts`):**
  - Starts Vite on `http://localhost:5174` with `VITE_API_BASE_URL=http://localhost:4100/api/v1` and `PLAYWRIGHT_E2E=1` (HMR disabled).
  - Runs sequentially (`workers: 1`) across `desktop` (`1440×900`, all 5 specs) and `mobile` (`375×812`, `public-auth.spec.ts`).
- **Commands:**
  - Headless (CI & local): `pnpm --filter web test:e2e`
  - Headed local debugging: `pnpm --filter web test:e2e:headed`
  - Install Chromium browser (first time): `pnpm --filter web exec playwright install chromium`

---

## 4. Local CI Verification

```bash
if grep -rnE 'TODO|FIXME|@ts-ignore|@ts-expect-error|eslint-disable|:\s*any\b|\bas\s+any\b|<any>' apps/ packages/ --exclude-dir=node_modules --exclude-dir=dist; then
  echo 'Forbidden pattern detected'; exit 1
fi
if grep -rnE '#[0-9a-fA-F]{3,8}|rgb\(|rgba\(|animate-bounce' apps/web/src/ --exclude-dir=assets --exclude=tokens.css; then
  echo 'Raw color or banned animation detected in UI code'; exit 1
fi
npx knip
pnpm format:check || true
pnpm --filter @iot-club/shared build \
  && pnpm -r typecheck \
  && pnpm -r lint \
  && pnpm -r test \
  && pnpm -r build
```
