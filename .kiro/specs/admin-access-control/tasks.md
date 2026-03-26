# Tasks: Admin Access Control

## Task List

- [x] 1. Database schema migrations
  - [x] 1.1 Add `role`, `banned_at`, `ban_reason` columns to `users` table
  - [x] 1.2 Create `audit_logs` table with all required columns and indexes
  - [x] 1.3 Create `announcements` table with all required columns and indexes
  - [x] 1.4 Add indexes on `users.role` and `users.banned_at`

- [x] 2. Backend: Auth middleware extensions
  - [x] 2.1 Extend `authenticate` middleware to SELECT `role`, `banned_at`, `ban_reason` from users and attach to `req.user`
  - [x] 2.2 Add banned user check in `authenticate` — return HTTP 403 if `banned_at` is not null
  - [x] 2.3 Add `requireAdmin` middleware export that checks `req.user.role === 'super_admin'` and returns 403 otherwise
  - [x] 2.4 Update `auth.js` register route to explicitly set `role = 'normal_user'` on INSERT

- [x] 3. Backend: Audit log utility
  - [x] 3.1 Create `server/utils/auditLog.js` with `logAdminAction({ adminUserId, actionType, targetEntity, targetEntityId, beforeState, afterState })` helper

- [x] 4. Backend: Admin routes — Users
  - [x] 4.1 Create `server/routes/admin/users.js` with `GET /api/admin/users` (paginated, filterable by role/ban/plan, searchable by name/email)
  - [x] 4.2 Add `GET /api/admin/users/:id` returning user detail with subscription info
  - [x] 4.3 Add `POST /api/admin/users/:id/ban` — sets `banned_at` and `ban_reason`, writes audit log
  - [x] 4.4 Add `POST /api/admin/users/:id/unban` — clears `banned_at` and `ban_reason`, writes audit log
  - [x] 4.5 Add `PUT /api/admin/users/:id/role` — updates role, guards against removing last super_admin (HTTP 409), writes audit log

- [x] 5. Backend: Admin routes — Subscriptions
  - [x] 5.1 Create `server/routes/admin/subscriptions.js` with `GET /api/admin/subscriptions/:userId`
  - [x] 5.2 Add `POST /api/admin/subscriptions/:userId/grant-tokens` — adds to `tokens_limit`, returns 422 if no active subscription, writes audit log
  - [x] 5.3 Add `POST /api/admin/subscriptions/:userId/cancel` — sets status to `cancelled`, writes audit log
  - [x] 5.4 Add `PUT /api/admin/subscriptions/:userId/plan` — updates `plan_id` and recalculates `tokens_limit`, writes audit log

- [x] 6. Backend: Admin routes — Analytics
  - [x] 6.1 Create `server/routes/admin/analytics.js` with `GET /api/admin/analytics/summary` (total users, active subs, tokens this month, runs this month)
  - [x] 6.2 Add `GET /api/admin/analytics/daily` with `start` and `end` query params (default last 30 days), returning per-day new users, tokens consumed, and pipeline runs
  - [x] 6.3 Add token consumption breakdown by pipeline type to the daily analytics response

- [x] 7. Backend: Admin routes — Pipeline Monitor
  - [x] 7.1 Create `server/routes/admin/pipelines.js` with `GET /api/admin/pipeline-runs` (all runs, filterable by status and pipeline type, includes user email)
  - [x] 7.2 Add `POST /api/admin/pipeline-runs/:id/cancel` — sets status to `cancelled`, writes audit log, returns 409 if run is not in a cancellable state

- [x] 8. Backend: Admin routes — Announcements
  - [x] 8.1 Create `server/routes/admin/announcements.js` with `GET /api/admin/announcements` (all announcements)
  - [x] 8.2 Add `POST /api/admin/announcements` — creates announcement with title, body, severity, optional expires_at, writes audit log
  - [x] 8.3 Add `PUT /api/admin/announcements/:id/deactivate` — sets `active = false`, writes audit log
  - [x] 8.4 Create public `GET /api/announcements/active` route (no admin auth) returning active non-expired announcements

- [x] 9. Backend: Admin routes — Audit Log
  - [x] 9.1 Create `server/routes/admin/auditLog.js` with `GET /api/admin/audit-log` (reverse chronological, filterable by action_type and date range, includes admin email via JOIN)

- [x] 10. Backend: Mount admin router
  - [x] 10.1 Create `server/routes/admin/index.js` that applies `[authenticate, requireAdmin]` to all sub-routes and exports the combined router
  - [x] 10.2 Mount admin router in `server/index.js` at `/api/admin`
  - [x] 10.3 Mount public announcements route in `server/index.js` at `/api/announcements`

- [x] 11. Frontend: AdminLayout and route guard
  - [x] 11.1 Create `client/components/AdminLayout.tsx` with sidebar nav (Users, Subscriptions, Analytics, Pipeline Monitor, Announcements, Audit Log) and logout handler
  - [x] 11.2 Add role guard in `AdminLayout` — on mount, if `user.role !== 'super_admin'`, redirect to `/dashboard`

- [x] 12. Frontend: Admin API client
  - [x] 12.1 Create `client/lib/adminApi.ts` with typed fetch wrappers for all `/api/admin/*` endpoints

- [x] 13. Frontend: Admin pages
  - [x] 13.1 Create `client/app/admin/page.tsx` that redirects to `/admin/users`
  - [x] 13.2 Create `client/app/admin/users/page.tsx` — user list with search, role/ban/plan filters, ban/unban/role-change actions
  - [x] 13.3 Create `client/app/admin/users/[id]/page.tsx` — user detail with subscription info, token grant form, plan override, subscription cancel
  - [x] 13.4 Create `client/app/admin/analytics/page.tsx` — summary metrics cards and daily breakdown charts
  - [x] 13.5 Create `client/app/admin/pipelines/page.tsx` — pipeline run table with status/type filters and cancel action
  - [x] 13.6 Create `client/app/admin/announcements/page.tsx` — announcement list with create form and deactivate action
  - [x] 13.7 Create `client/app/admin/audit-log/page.tsx` — audit log table with action type and date range filters

- [x] 14. Frontend: Dashboard integration
  - [x] 14.1 Update `client/app/dashboard/page.tsx` to fetch active announcements from `/api/announcements/active` and render dismissible banners
  - [x] 14.2 Update `client/components/DashboardLayout.tsx` to show an "Admin Panel" link when `user.role === 'super_admin'`

- [x] 15. Tests
  - [x] 15.1 Unit tests for `requireAdmin` middleware (normal_user → 403, super_admin → pass, missing role → 403)
  - [x] 15.2 Unit tests for banned user check in `authenticate` (banned_at set → 403, null → pass)
  - [x] 15.3 Unit tests for last-super-admin guard in role update route
  - [x] 15.4 Unit tests for token grant validation (no active subscription → 422)
  - [x] 15.5 Unit tests for announcement active/expiry filter logic
  - [x] 15.6 Property test (P1): for any normal_user JWT, all /api/admin/* routes return 403
  - [x] 15.7 Property test (P2): for any missing/invalid token, /api/admin/* routes return 401
  - [x] 15.8 Property test (P3): for any user with banned_at set, login returns 403
  - [x] 15.9 Property test (P4): ban then unban round-trip restores null banned_at and ban_reason
  - [x] 15.10 Property test (P5): token grant increases tokens_limit by exact grant amount
  - [x] 15.11 Property test (P6): token grant with no active subscription returns 422
  - [x] 15.12 Property test (P7): every admin write action produces exactly one complete audit log entry
  - [x] 15.13 Property test (P8): active announcements endpoint returns exactly active non-expired announcements
  - [x] 15.14 Property test (P9): removing last super_admin role returns 409 and leaves role unchanged
  - [x] 15.15 Property test (P10): every new registration results in role = 'normal_user'
