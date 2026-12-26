# Architecture

## System Overview

```mermaid
flowchart LR
  Browser["React 19 SPA (apps/web)"] -->|"HTTPS / JSON + Bearer JWT + HttpOnly Cookie"| Api["Express 4 API (apps/api)"]
  Api -->|"Mongoose 9 (ACID Transactions)"| Mongo[("MongoDB 8 Replica Set")]
  Api -->|"Signed Upload Stream / Destroy"| Cloudinary["Cloudinary Media Storage"]
  Api -->|"REST POST (fetch + api-key)"| Brevo["Brevo Transactional Email API"]
  Shared["@iot-club/shared (Zod 4 + DTOs)"] -.->|"Compile & Runtime Schemas"| Browser
  Shared -.->|"Compile & Runtime Schemas"| Api
```

## Workspace Boundaries

- **`packages/shared`:** Shared Zod 4 `.strict()` request/query/param schemas, enums (`USER_ROLES`, `EVENT_STATUSES`, `PROJECT_STATUSES`, `HACKATHON_STATUSES`, `PAYMENT_STATUSES`, etc.), TypeScript DTO interfaces, `ERROR_CODES`, and `Asia/Kolkata` date formatting (`DD MMM YYYY, hh:mm A`).
- **`apps/api`:** Express backend:
  - `config/`: Zod env loader (`env.ts`), MongoDB connection & `withTransaction()` (`connection.ts`), Pino logger (`logger.ts`).
  - `middleware/`: `requestIdMiddleware`, `sanitizeMongoOperators`, `requireAuth` / `optionalAuth` / `requireRole` / `requireSameOrigin`, `validateRequest`, `multer` upload filters, `errorHandler`.
  - `routes/`: `/api/v1` route handlers returning `{ success: true, data, meta }` or `{ success: false, error }`.
  - `services/`: Business logic, RBAC/ownership checks, ACID transactions, and audit logs. Larger domains are split into `services/auth/`, `services/events/`, `services/attendance/`, `services/projects/`, and `services/hackathons/` (`hackathon-crud`, `hackathon-teams`, `hackathon-payments`, `hackathon-submissions`, `hackathon-judging`) with `*.service.ts` facade re-exports.
  - `db/models/`: 15 Mongoose 9 model files defining collections and indexes (`Event`, `EventRegistration`, `Attendance`, `Hackathon`, `HackathonTeam`, `HackathonTeamMember`, `HackathonSubmission`, `HackathonJudge`, `HackathonEvaluation`, `Project`, `ProjectMembership`, `ProjectUpdate`, `PointTransaction`, `Badge`, `UserBadge`, `User`, `UserSession`, `PasswordResetToken`, `MembershipApplication`, `WhitelistedEmail`, `Announcement`, `Notification`, `UserNotificationPreference`, `HomePageConfig`, `AuditLog`).
  - `lib/`: Crypto/JWT (`crypto.ts`), Cloudinary (`cloudinary.ts`), raster magic-byte validation (`image-validation.ts`), cookies (`cookies.ts`), CSV formula-safe escaping (`csv.ts`), `AppError` (`errors.ts`), response helpers (`response.ts`).
  - `cli/` & `scripts/`: Operational scripts (`bootstrap-admin.ts`, `sync-indexes.ts`) and dev-only seed/simulation scripts (`seed-realistic-club.ts`, `simulate-hack-the-things.ts`).
- **`apps/web`:** React 19 SPA organized by domain under `src/features/` (`portal`, `auth`, `events`, `projects`, `hackathons`, `points`, `communications`, `profile`, `admin`), shared primitives under `src/components/` (`Primitives.tsx`, `MemberSearchPicker.tsx`, `CopyButton.tsx`, `OfflineBanner.tsx`), and modular portal stylesheets under `src/features/portal/styles/` imported by `portal.css`.

## Key Flows

### 1. Authentication, Deep Links & Sessions
- Passwords use Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- Login/register issues a short-lived Access JWT (`ACCESS_TOKEN_TTL`, default `15m`, stored strictly in memory) and a 14-day rotating Refresh JWT in an `HttpOnly`, `SameSite=Strict` cookie scoped to `/api/v1/auth`.
- `AuthProvider` deduplicates its mount-time `/auth/refresh` bootstrap call so React `StrictMode` double-mounting does not trigger refresh-token reuse detection.
- On `401`/session expiry, protected routes redirect to `/login?next=<encoded-internal-path>` validated by `sanitizeNextPath` to block open redirects.

### 2. Events, Paid Verification & QR Check-In
- `EventRegistration` enforces capacity and waitlist promotion inside MongoDB transactions (`withTransaction`) with a partial unique index on `{ eventId: 1, userId: 1 }` for `confirmed | waitlisted`.
- Paid events and paid hackathons share `paymentConfigShape` (`requiresPayment`, `feeAmount`, `upiId`, `bankingName`, `paymentQr`, `paymentInstructions`), enforce a 12-digit UPI Reference Number (`/^\d{12}$/`), and require a `paymentScreenshot` upload before entering `pending_verification`. Staff verify proofs (`confirmed`, `rejected`, `flagged_hold`) in `PaymentVerificationQueue` with zoom/rotate preview, keyboard navigation, audit logging, and Brevo status emails.
- Confirmed members fetch a signed QR ticket (`GET /api/v1/events/:id/qr-ticket`, signed with `QR_SIGNING_SECRET`). Staff scan tokens via `POST /api/v1/events/:id/attendance/qr-checkin` or mark walk-ins/manual check-in. Out-of-window check-in (`[startsAt - 30m, endsAt + 72h]`) requires `admin`.

### 3. Hackathons, Slugs & Dedicated Landing Page
- Hackathons require `venue` and `registrationOpensAt` (`< registrationClosesAt`) and support configurable `slug` (auto-generated from `title` if omitted), `tracks`, `minTeamSize`/`maxTeamSize`, weighted `judgingRubric`, `submissionRequirements`, `postRegistrationMessage`, and track-scoped judge assignments with COI checks.
- `/events/hack-the-things` is mounted explicitly before `/events/:slug` and fetches live DB data via `GET /api/v1/hackathons/slug/hack-the-things`. Generic `/events/:slug` routes also resolve hackathon slugs via `GET /api/v1/hackathons/slug/:slug` when no event matches.

### 4. Points Ledger & Compensating Reversals
- `PointTransaction` is append-only with unique `idempotencyKey` and a unique partial index on `reversesTransactionId`.
- Marking attendance `present` awards `attendancePoints` idempotently; revoking attendance inserts a negative `reversal` transaction without mutating history. `core` and `admin` accounts are excluded from leaderboard rankings and personal point/badge awards.

### 5. Media Uploads, Compression & Email
- Client-side `compressImageFile` resizes/compresses screenshots and banners before upload; server-side `multer` + `assertValidRasterImage` (JPEG/PNG/WebP magic bytes; 5 MB standard, 2 MB navbar logo) remains authoritative and streams to Cloudinary (`iot-club/<folder>`).
- `emailService` (`apps/api/src/services/email.service.ts`) sends non-blocking post-commit emails via Brevo REST API (`https://api.brevo.com/v3/smtp/email`) for membership invites, password resets, registration/payment updates, and hackathon `results_published` team-lead notifications.

### 6. CSV Exports & Member Search
- Attendance and leaderboard CSVs (`GET /api/v1/events/:id/attendance/export`, `GET /api/v1/leaderboard/export`, plus filter-aware roster export) use RFC 4180 quoting and prefix formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'`.
- All member dropdowns use submit-only `<MemberSearchPicker />` (`Enter` or **Search** button; zero keystroke fetches) backed by `/api/v1/users` (staff) and `/api/v1/users/lookup` (`min(2)` chars, `limit <= 25`).
