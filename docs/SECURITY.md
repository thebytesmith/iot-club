# Security Policy & Controls

## 1. Authentication, Passwords & Sessions

- **Password Hashing:** Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`) in `apps/api/src/lib/crypto.ts`.
- **JWT Pinning & Purpose Isolation:**
  - All `jwt.sign` calls pin `algorithm: "HS256"` and all `jwt.verify` calls pin `algorithms: ["HS256"]`.
  - `verifyAccessToken` explicitly rejects any token containing a `purpose` claim (preventing `membership_invite` tokens from being accepted as access tokens) and verifies `sub`, `role`, `sessionId`, and `tokenVersion`.
  - Every `requireAuth` check loads the user and `UserSession` from MongoDB to verify `user.status === "active"`, `user.tokenVersion === payload.tokenVersion`, and that the session is unrevoked and unexpired.
- **Session Rotation & Reuse Detection (`apps/api/src/services/auth/token-session.service.ts`):**
  - Refresh tokens are stored as SHA-256 hashes (`sha256Hex`) in `UserSession`.
  - Refreshing rotates the session atomically inside a transaction (`findOneAndUpdate` with `isRotated: false`).
  - Presenting an already-rotated or revoked refresh token revokes the entire `tokenFamilyId` and logs a `TOKEN_REUSE_DETECTED` `AuditLog`.
- **Password Reset (`apps/api/src/services/auth/password-reset.service.ts`):**
  - Reset tokens are generated via `crypto.randomBytes(32)`, stored as SHA-256 hashes with 1-hour expiry and single-use `usedAt`, and password reset/change increments `User.tokenVersion` and revokes active sessions.

## 2. Cookies, CORS, CSRF & Security Headers

- **Refresh Cookie (`apps/api/src/lib/cookies.ts`):**
  - `httpOnly: true`
  - `sameSite: "strict"`
  - `path: "/api/v1/auth"`
  - `secure: env.NODE_ENV === "production" || env.COOKIE_SECURE`
- **Access Token Storage & Deep Links:**
  - Access JWTs are stored strictly in memory on the frontend (`apps/web/src/lib/api-client.ts`), never in `localStorage` or `sessionStorage`.
  - Session-expiry redirects append `?next=<encoded-internal-path>` validated by `sanitizeNextPath` (`apps/web/src/lib/safe-next.ts`) to block external/protocol-relative/backslash open redirects.
- **CORS & CSRF Parity:**
  - Both Express `cors({ origin: env.allowedCorsOrigins, credentials: true })` (`apps/api/src/app.ts`) and `requireSameOrigin` (`apps/api/src/middleware/auth.ts`) validate against the single `CORS_ORIGINS` allowlist parsed in `apps/api/src/config/env.ts`.
  - Cookie-authenticated endpoints (`/api/v1/auth/refresh`, `/api/v1/auth/logout`) enforce `requireSameOrigin` (`Origin` / `Referer` check).
- **Headers & Proxy Assumption:**
  - `helmet()` is enabled globally in `apps/api/src/app.ts`.
  - `app.set("trust proxy", 1)` trusts the first reverse-proxy hop for `X-Forwarded-For` (rate limiting and audit IP logging). In production, the API must sit behind a single trusted reverse proxy that strips/overwrites client-supplied `X-Forwarded-For` headers.

## 3. Authorization & RBAC Matrix

Authorization is enforced in middleware (`requireAuth`, `requireRole(...)`) and in the service layer (`apps/api/src/services/`). `core` and `admin` are strictly management/organizing roles and receive `403 FORBIDDEN` on personal participation and `/me` attendee/member endpoints.

| Resource / Action | Public | `participant` | `member` | `core` | `admin` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Auth (`/register`, `/login`, `/forgot-password`, `/reset-password`) | Allow (rate-limited) | Allow | Allow | Allow | Allow |
| Own Profile & Sessions (`/users/me*`) | `401` | Allow (avatar restricted to member+) | Allow | Allow | Allow |
| Active User Lookup (`/users/lookup`) | `401` | Minimal fields (`id`, `fullName`, `department?`; `limit <= 25`, `q >= 2`) | Allow | Allow | Allow |
| Member Directory & Manage (`/users`, `/users/:id`) | `401` | `403` | `403` | Read + manage `member` status | Full manage (last-admin protected `409`) |
| Audit Logs (`/audit-logs`) | `401` | `403` | `403` | `403` | Read |
| Membership Applications & Whitelist (`/membership/*`) | `POST /applications` only | `403` | `403` | `403` | Full manage |
| Home Config (`/home-config`) | `GET /` only | `403` | `403` | `403` | Full manage & media upload |
| Events & Attendance (`/events/*`, `/registrations/me`, `/attendance/me`) | Public read | Register / cancel / QR ticket / `me` | Register / cancel / QR ticket / `me` | Manage events, payment verification & in-window check-in (`403` on register / participate / cancel / QR ticket / `me`) | Full manage (`403` on register / participate / cancel / QR ticket / `me`) |
| Points & Badges (`/points/*`, `/badges/*`) | `401` | `403` | Read own & leaderboard | `±100` adjust & award badges to `member` (`403` on `/me`, excluded from leaderboard & personal awards) | Uncapped adjust & award badges to `member` (`403` on `/me`, excluded from leaderboard & personal awards) |
| CSV Exports (`/events/:id/attendance/export`, `/leaderboard/export`) | `401` | `403` | `403` | Allow | Allow |
| Projects (`/projects/*`) | Public active/completed read | `403` on create/join | Create, request-join, invite, leave, manage own | Approve/reject (not self) & moderation (`403` on create / request-join / invite / accept / decline / leave) | Full manage (`403` on create / request-join / invite / accept / decline / leave) |
| Hackathons (`/hackathons/*`) | Published read | Teams & submissions (`needsPowerSocket` hidden for other teams) | Teams & submissions (`needsPowerSocket` hidden for other teams) | Manage hackathons, payment verification, check-in & judges (`403` on team participation/submission) | Full manage (`403` on team participation/submission) |

## 4. Rate Limiting

Configured in `apps/api/src/routes/auth.routes.ts` and `apps/api/src/routes/membership.routes.ts` using `express-rate-limit` (15-minute windows):
- **20 requests / 15 min per IP** (independent limiters): `POST /api/v1/auth/login`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/change-password`.
- **100 requests / 15 min per IP:** `GET /api/v1/auth/invite-details`, `POST /api/v1/auth/register`, `POST /api/v1/auth/register-participant`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/reset-password`.
- **30 requests / 15 min per IP:** `POST /api/v1/membership/applications`.

## 5. Input Sanitization, File Uploads & Export Safety

- **NoSQL Injection Prevention:** `sanitizeMongoOperators` (`apps/api/src/middleware/sanitize.ts`) rejects `$`-prefixed or `.`-containing keys in `req.body` and `req.query`. Regex queries escape user input via `.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`. Zod `.strict()` schemas validate params, query, and body (`validateRequest`).
- **Upload Magic-Byte Validation:** All uploaded images (avatars, event banners, payment QRs, payment screenshots, project gallery up to 5 images, home people portraits, and `home-branding` navbar logos) pass both `multer` MIME/size filters (`5 MB` standard, `2 MB` navbar logo) and `assertValidRasterImage(buffer)` (`apps/api/src/lib/image-validation.ts`), restricting uploads to valid JPEG, PNG, and WebP magic bytes. SVGs are disallowed.
- **HTML & CSV Injection Protection:**
  - Transactional emails escape interpolated user strings (`&`, `<`, `>`, `"`, `'`) with `escapeHtml()` (`apps/api/src/services/email.service.ts`) and include plain-text `textContent`.
  - CSV exports (`apps/api/src/lib/csv.ts` and `apps/web/src/lib/csv-export.ts`) prefix cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` and quote/escape per RFC 4180.
- **Error Sanitization:** `errorHandler` (`apps/api/src/middleware/error-handler.ts`) logs internal errors via Pino with `requestId` and returns generic sanitized `500 INTERNAL_ERROR` payloads to clients.
