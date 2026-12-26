# API Reference (`/api/v1`)

All endpoints return JSON envelopes unless returning a CSV file download:
- **Success:** `{ "success": true, "data": ..., "meta": { "requestId": "...", "pagination"?: { "nextCursor": "...", "hasMore": boolean } } }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "...", "details"?: [...], "requestId": "..." } }`

---

## Health (`/api/v1/health`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Readiness check (`200` when MongoDB connected, `503` otherwise) |

## Auth (`/api/v1/auth`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/invite-details` | Public (`authRateLimiter`) | Validate membership invite token and return prefill details |
| `POST` | `/register` | Public (`authRateLimiter`) | Register an approved member account (`201`, sets refresh cookie) |
| `POST` | `/register-participant` | Public (`authRateLimiter`) | Register external participant account (`201`, sets refresh cookie) |
| `POST` | `/login` | Public (strict 20/15m limiter) | Authenticate with email/password (`200`, sets refresh cookie) |
| `POST` | `/refresh` | Refresh Cookie + `requireSameOrigin` (`authRateLimiter`) | Rotate refresh cookie and issue new access token |
| `POST` | `/logout` | Refresh Cookie + `requireSameOrigin` | Revoke session and clear refresh cookie |
| `POST` | `/forgot-password` | Public (strict 20/15m limiter) | Request password reset email (`202` uniform response) |
| `POST` | `/reset-password` | Public (`authRateLimiter`) | Reset password with raw token and revoke sessions |
| `POST` | `/change-password` | `requireAuth` (strict 20/15m limiter) | Change own password and clear refresh cookie |

## Users (`/api/v1/users`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/me` | `requireAuth` | Fetch current user profile |
| `PATCH` | `/me` | `requireAuth` | Update own profile fields |
| `POST` | `/me/avatar` | `requireAuth` + `member` / `core` / `admin` | Upload/replace avatar (`multipart/form-data`, max 5 MB) |
| `DELETE` | `/me/avatar` | `requireAuth` + `member` / `core` / `admin` | Remove avatar and clean up Cloudinary asset |
| `GET` | `/me/sessions` | `requireAuth` | List active sessions for current user |
| `DELETE` | `/me/sessions/:id` | `requireAuth` | Revoke a specific active session |
| `GET` | `/lookup` | `requireAuth` | Minimal active-user lookup (`id`, `fullName`, `department?`; supports `q` `min(2)`, `limit <= 25`, `scope`, `role`) |
| `GET` | `/` | `requireAuth` + `core` / `admin` | Cursor-paginated member directory (supports `q` `min(2)`, `search`, `role`, `roles`, `status`, `limit`) |
| `PATCH` | `/:id` | `requireAuth` + `core` / `admin` | Update user role/status (enforced by service hierarchy & last-admin guard) |

## Audit Logs (`/api/v1/audit-logs`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `requireAuth` + `admin` | Cursor-paginated immutable audit log feed |

## Membership (`/api/v1/membership`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/applications` | Public (`applicationRateLimiter`, 30/15m) | Submit club membership application |
| `GET` | `/applications` | `requireAuth` + `admin` | List membership applications |
| `POST` | `/applications/:id/review` | `requireAuth` + `admin` | Approve an application (sends invite email) or reject it |
| `GET` | `/whitelist` | `requireAuth` + `admin` | List approved email addresses |
| `POST` | `/whitelist` | `requireAuth` + `admin` | Approve an email address for manual registration |
| `DELETE` | `/whitelist/:id` | `requireAuth` + `admin` | Remove an approved email address |

## Home Config (`/api/v1/home-config`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Fetch public home page configuration and featured projects |
| `PUT` | `/` | `requireAuth` + `admin` | Update home page configuration |
| `POST` | `/media` | `requireAuth` + `admin` | Upload people portrait image (`home-people`) |
| `POST` | `/logo` | `requireAuth` + `admin` | Upload navbar logo raster image (`home-branding`, max 2 MB) |

## Events (`/api/v1/events`), Registrations, Payments & Attendance
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `optionalAuth` | List events (filtered by visibility/role) |
| `GET` | `/slug/:slug` | `optionalAuth` | Fetch event details by URL slug |
| `GET` | `/:id` | `optionalAuth` | Fetch event details (`meetingUrl` and `resourcesUrl` gated to confirmed/staff) |
| `POST` | `/` | `requireAuth` + `core` / `admin` | Create draft event (optional `slug`, `contactInfo`, `paymentConfig`, workshop fields) |
| `PATCH` | `/:id` | `requireAuth` (creator / co-organizer / `admin` in service) | Update event details (returns `409` on duplicate `slug`) |
| `POST` | `/:id/banner` | `requireAuth` + `core` / `admin` | Upload/replace event banner |
| `DELETE` | `/:id/banner` | `requireAuth` + `core` / `admin` | Remove event banner |
| `POST` | `/:id/payment-qr` | `requireAuth` + `core` / `admin` | Upload/replace event UPI payment QR image |
| `DELETE` | `/:id/payment-qr` | `requireAuth` + `core` / `admin` | Remove event UPI payment QR image |
| `POST` | `/:id/status` | `requireAuth` (staff/owner in service) | Transition event status (`draft` / `published` / `completed` / `cancelled` / `archived`) |
| `DELETE` | `/:id` | `requireAuth` (staff/owner in service) | Delete draft event |
| `POST` | `/:id/register` | `requireAuth` (`member` / `participant`; `403` for `core` / `admin`) | Register authenticated user (enforces `registrationOpensAt` & capacity) |
| `POST` | `/:id/participate` | `optionalAuth` (`403` for `core` / `admin`) | Public/authenticated participation (supports multipart payment screenshot) |
| `POST` | `/:id/cancel` | `requireAuth` (`403` for `core` / `admin`) | Cancel own registration (promotes waitlist if enabled) |
| `POST` | `/:id/registrations/:registrationId/payment-screenshot` | `requireAuth` | Upload payment screenshot for pending paid registration |
| `POST` | `/:id/registrations/:registrationId/verify-payment` | `requireAuth` + `core` / `admin` | Verify paid registration (`confirm` / `reject` / `flagged_hold`) |
| `POST` | `/:id/registrations/:registrationId/resend-confirmation` | `requireAuth` + `core` / `admin` | Resend confirmation email for confirmed registration |
| `GET` | `/:id/registrations` | `requireAuth` (event staff in service) | List event registration & payment queue |
| `GET` | `/:id/attendance` | `requireAuth` (event staff in service) | List event attendance records |
| `GET` | `/:id/attendance/export` | `requireAuth` (event staff in service) | Direct-download formula-safe attendance CSV |
| `POST` | `/:id/attendance/mark` | `requireAuth` (event staff in service) | Mark registered participant `present` & award points idempotently |
| `POST` | `/:id/attendance/walk-in` | `requireAuth` (event staff in service) | Register walk-in and mark `present` |
| `POST` | `/:id/attendance/revoke` | `requireAuth` (event staff in service) | Revoke attendance & insert compensating point reversal |
| `GET` | `/:id/qr-ticket` | `requireAuth` (`403` for `core` / `admin`) | Generate signed QR check-in token for confirmed registration |
| `POST` | `/:id/attendance/qr-checkin` | `requireAuth` (event staff in service) | Verify QR token and check in attendee |

Mounted separately for current-user views (`403` for `core` / `admin`):
- `GET /api/v1/registrations/me` (`requireAuth`): Current user's registrations
- `GET /api/v1/attendance/me` (`requireAuth`): Current user's attendance summary

## Points (`/api/v1/points`), Leaderboard (`/api/v1/leaderboard`) & Badges (`/api/v1/badges`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/points/me` | `requireAuth` (`member` only; `403` for `core` / `admin`) | Own point balance and transaction history |
| `GET` | `/points/leaderboard` | `requireAuth` + `member` / `core` / `admin` | Leaderboard (`this_semester` / `this_year` / `all_time`; excludes `core` / `admin`) |
| `POST` | `/points/adjust` | `requireAuth` + `core` / `admin` | Manual point adjustment to `member` (`core` capped at `±100`, no self-award) |
| `GET` | `/leaderboard/export` | `requireAuth` + `core` / `admin` | Direct-download formula-safe leaderboard CSV |
| `GET` | `/badges` | `requireAuth` + `member` / `core` / `admin` | List badge catalog |
| `GET` | `/badges/me` | `requireAuth` (`member` only; `403` for `core` / `admin`) | List badges earned by current user |
| `POST` | `/badges` | `requireAuth` + `core` / `admin` | Create badge definition |
| `POST` | `/badges/award` | `requireAuth` + `core` / `admin` | Award badge to a `member` |

## Projects (`/api/v1/projects`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `optionalAuth` | List projects (filterable by `category`, `openForContributors`, `search`, `status`) |
| `GET` | `/:id` | `optionalAuth` | Fetch project detail, stacks, team members, updates, and gallery |
| `POST` | `/` | `requireAuth` (`member` only; `403` for `core` / `admin`) | Create project (`draft` or `pending_approval`) |
| `PATCH` | `/:id` | `requireAuth` (project leader or staff) | Update project fields (`category`, `hardwareStack`, `techStack`, `documentationUrl`, `openForContributors`, `lookingForRoles`) |
| `POST` | `/:id/review` | `requireAuth` (`core` / `admin`, no self-approval) | Approve, reject, complete, or archive project |
| `POST` | `/:id/request-join` | `requireAuth` (`member` only; `403` for `core` / `admin`) | Request to join an active project |
| `POST` | `/:id/approve-request` | `requireAuth` (leader / staff) | Approve a member's join request |
| `POST` | `/:id/reject-request` | `requireAuth` (leader / staff) | Reject a member's join request |
| `POST` | `/:id/invite` | `requireAuth` (leader / staff) | Invite member to project team |
| `POST` | `/:id/accept` | `requireAuth` (`member` invitee; `403` for `core` / `admin`) | Accept project team invitation |
| `POST` | `/:id/decline` | `requireAuth` (`member` invitee; `403` for `core` / `admin`) | Decline project team invitation |
| `POST` | `/:id/leave` | `requireAuth` (`member`; `403` for `core` / `admin`) | Leave project team |
| `POST` | `/:id/transfer-leadership` | `requireAuth` (leader / staff) | Transfer project leadership |
| `POST` | `/:id/updates` | `requireAuth` (active team member) | Post progress update |
| `POST` | `/:id/images` | `requireAuth` (leader / staff) | Upload gallery images (max 5 total per project) |
| `PATCH` | `/:id/images/:imageId/cover` | `requireAuth` (leader / staff) | Set primary cover image |
| `DELETE` | `/:id/images/:imageId` | `requireAuth` (leader / staff) | Delete gallery image and clean up Cloudinary asset |
| `DELETE` | `/:id` | `requireAuth` (leader / staff) | Delete draft project |

## Hackathons (`/api/v1/hackathons`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | `optionalAuth` | List hackathons |
| `GET` | `/slug/:slug` | `optionalAuth` | Fetch hackathon detail, teams, and submissions by slug |
| `GET` | `/:id` | `optionalAuth` | Fetch hackathon detail, teams, and submissions by ObjectId (`needsPowerSocket` masked from non-staff non-members) |
| `POST` | `/` | `requireAuth` + `core` / `admin` | Create hackathon (supports `slug`, `tracks`, `paymentConfig`, `contactInfo`, `postRegistrationMessage`, `submissionRequirements`) |
| `PATCH` | `/:id` | `requireAuth` + `core` / `admin` | Update hackathon fields (returns `409` on duplicate `slug`) |
| `POST` | `/:id/payment-qr` | `requireAuth` + `core` / `admin` | Upload/replace hackathon UPI payment QR image |
| `DELETE` | `/:id/payment-qr` | `requireAuth` + `core` / `admin` | Remove hackathon UPI payment QR image |
| `POST` | `/:id/status` | `requireAuth` + `core` / `admin` | Transition hackathon lifecycle (`results_published` emails team leads only) |
| `POST` | `/:id/teams` | `requireAuth` (`member` / `participant`; `403` for `core` / `admin`) | Create hackathon team (`track` validated against `tracks[]`, `projectType`, `needsPowerSocket`) |
| `POST` | `/:id/teams/:teamId/invite` | `requireAuth` (team leader; `403` for `core` / `admin`) | Invite member to hackathon team |
| `POST` | `/:id/teams/:teamId/accept` | `requireAuth` (invitee; `403` for `core` / `admin`) | Accept team invitation |
| `POST` | `/:id/teams/:teamId/payment-screenshot` | `requireAuth` (team leader) | Upload or resubmit team payment screenshot & 12-digit UPI Reference Number |
| `POST` | `/:id/teams/:teamId/register` | `requireAuth` (team leader; `403` for `core` / `admin` or before `registrationOpensAt`) | Finalize team registration |
| `GET` | `/:id/payments` | `requireAuth` + `core` / `admin` | Paginated, filterable team payment verification queue (`status`, `q`, `page`, `limit <= 25`) |
| `GET` | `/:id/payments/export` | `requireAuth` + `core` / `admin` | Filter-aware, formula-safe CSV export of team payments |
| `POST` | `/:id/teams/:teamId/payment/verify` | `requireAuth` + `core` / `admin` | Verify paid team registration (`confirm` / `reject` / `flag_hold`) with AuditLog & Brevo email |
| `POST` | `/:id/teams/:teamId/payment/resend-confirmation` | `requireAuth` + `core` / `admin` | Resend confirmation email for a confirmed team payment |
| `POST` | `/:id/teams/:teamId/members/:memberId/check-in` | `requireAuth` + `core` / `admin` | Toggle individual team member check-in |
| `PUT` | `/:id/teams/:teamId/submission` | `requireAuth` (team member; `403` for `core` / `admin`) | Upsert team submission (enforces dynamic `submissionRequirements`) |
| `POST` | `/:id/judges` | `requireAuth` + `core` / `admin` | Assign judge with optional `assignedTracks` (COI-checked) |
| `POST` | `/:id/submissions/:submissionId/evaluate` | `requireAuth` (assigned judge, COI & track-checked) | Submit weighted rubric evaluation |

## Announcements (`/api/v1/announcements`) & Notifications (`/api/v1/notifications`)
| Method | Path | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/announcements` | `optionalAuth` | List active announcements visible to caller |
| `POST` | `/announcements` | `requireAuth` + `core` / `admin` | Publish announcement and fan out in-app notifications |
| `GET` | `/notifications` | `requireAuth` | List own in-app notifications |
| `POST` | `/notifications/:id/read` | `requireAuth` | Mark notification as read |
| `GET` | `/notifications/preferences` | `requireAuth` | Fetch notification preferences |
| `PUT` | `/notifications/preferences` | `requireAuth` | Update notification preferences |
