# Design Document: Admin Access Control

## Overview

This design adds a Role-Based Access Control (RBAC) system to PipelineHub, introducing a `super_admin` role alongside the existing `normal_user` role. The implementation extends the current JWT-based auth system, adds a dedicated admin API router, and creates a separate `/admin` frontend panel built with Next.js App Router.

The design follows the existing patterns: Express middleware chains on the backend, React client components with localStorage-based auth on the frontend, and PostgreSQL for all persistence.

---

## Architecture

```mermaid
graph TD
    subgraph Frontend
        A[/dashboard] -->|role=super_admin| B[Admin Link]
        B --> C[/admin - AdminLayout]
        C --> D[Users Page]
        C --> E[Analytics Page]
        C --> F[Pipeline Monitor]
        C --> G[Announcements]
        C --> H[Audit Log]
        C --> I[Subscriptions]
    end

    subgraph Backend
        J[/api/admin/*] --> K[authenticate middleware]
        K --> L[requireAdmin middleware]
        L --> M[Admin Route Handlers]
        M --> N[auditLog helper]
        N --> O[(audit_logs table)]
    end

    subgraph Database
        P[(users + role + banned_at)]
        Q[(announcements)]
        O
    end

    C -->|JWT Bearer| J
    M --> P
    M --> Q
```

**Key architectural decisions:**

- `requireAdmin` middleware is a thin wrapper that checks `req.user.role === 'super_admin'` — it always runs after `authenticate`, never standalone.
- Audit logging is a synchronous helper called inside each admin route handler before sending the response, ensuring no write action goes unlogged.
- The frontend `/admin` route tree uses a dedicated `AdminLayout` component (parallel to `DashboardLayout`) with its own auth guard that redirects non-admins to `/dashboard`.
- Announcements are fetched by the regular dashboard on load — no separate polling needed.

---

## Components and Interfaces

### Backend

#### `server/middleware/auth.js` (extended)

Add `requireAdmin` middleware and extend `authenticate` to read `role` and `banned_at`:

```js
// authenticate: extend DB query to include role, banned_at, ban_reason
SELECT id, email, name, role, banned_at, ban_reason, created_at FROM users WHERE id = $1

// requireAdmin: new export
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'super_admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};
```

#### `server/utils/auditLog.js` (new)

```js
async function logAdminAction({ adminUserId, actionType, targetEntity, targetEntityId, beforeState, afterState })
// Inserts a row into audit_logs
```

#### `server/routes/admin/` (new directory)

| File | Routes |
|---|---|
| `users.js` | `GET /api/admin/users`, `GET /api/admin/users/:id`, `POST /api/admin/users/:id/ban`, `POST /api/admin/users/:id/unban`, `PUT /api/admin/users/:id/role` |
| `subscriptions.js` | `GET /api/admin/subscriptions/:userId`, `POST /api/admin/subscriptions/:userId/grant-tokens`, `POST /api/admin/subscriptions/:userId/cancel`, `PUT /api/admin/subscriptions/:userId/plan` |
| `analytics.js` | `GET /api/admin/analytics/summary`, `GET /api/admin/analytics/daily` |
| `pipelines.js` | `GET /api/admin/pipeline-runs`, `POST /api/admin/pipeline-runs/:id/cancel` |
| `announcements.js` | `GET /api/admin/announcements`, `POST /api/admin/announcements`, `PUT /api/admin/announcements/:id/deactivate` |
| `auditLog.js` | `GET /api/admin/audit-log` |

All routes are mounted in `server/index.js` under `/api/admin` with `[authenticate, requireAdmin]` applied at the router level.

#### Public endpoint (no admin auth)

`GET /api/announcements/active` — returns active non-expired announcements for the dashboard.

### Frontend

#### New pages under `client/app/admin/`

| Route | Component |
|---|---|
| `/admin` | Redirects to `/admin/users` |
| `/admin/users` | User list with search/filter |
| `/admin/users/[id]` | User detail + subscription management |
| `/admin/analytics` | Metrics dashboard |
| `/admin/pipelines` | Pipeline run monitor |
| `/admin/announcements` | Announcement management |
| `/admin/audit-log` | Audit log viewer |

#### `client/components/AdminLayout.tsx` (new)

Mirrors `DashboardLayout` but with admin nav items. On mount, checks `user.role` from localStorage; if not `super_admin`, calls `router.push('/dashboard')`.

#### `client/lib/adminApi.ts` (new)

Typed fetch wrappers for all `/api/admin/*` endpoints, reusing the token from localStorage.

---

## Data Models

### Schema migrations (new columns and tables)

```sql
-- Extend users table
ALTER TABLE users
  ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'normal_user',
  ADD COLUMN banned_at TIMESTAMP,
  ADD COLUMN ban_reason TEXT;

CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_banned_at ON users(banned_at);

-- Audit log (immutable — no UPDATE/DELETE granted to app user)
CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  admin_user_id INTEGER NOT NULL REFERENCES users(id),
  action_type VARCHAR(100) NOT NULL,
  target_entity VARCHAR(100) NOT NULL,
  target_entity_id INTEGER,
  before_state JSONB,
  after_state JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_admin_user_id ON audit_logs(admin_user_id);
CREATE INDEX idx_audit_logs_action_type ON audit_logs(action_type);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- Platform announcements
CREATE TABLE announcements (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMP,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_announcements_active ON announcements(active);
CREATE INDEX idx_announcements_expires_at ON announcements(expires_at);
```

### Key query patterns

**User list with subscription info (paginated, filterable):**
```sql
SELECT u.id, u.email, u.name, u.role, u.created_at, u.banned_at,
       s.status as sub_status, p.name as plan_name
FROM users u
LEFT JOIN subscriptions s ON s.user_id = u.id AND s.status = 'active'
LEFT JOIN plans p ON p.id = s.plan_id
WHERE ($1::text IS NULL OR u.role = $1)
  AND ($2::boolean IS NULL OR (u.banned_at IS NOT NULL) = $2)
  AND ($3::text IS NULL OR u.email ILIKE '%' || $3 || '%' OR u.name ILIKE '%' || $3 || '%')
ORDER BY u.created_at DESC
LIMIT $4 OFFSET $5;
```

**Daily analytics:**
```sql
SELECT DATE(created_at) as day,
       COUNT(*) FILTER (WHERE table_name = 'users') as new_users,
       SUM(tokens_consumed) FILTER (WHERE table_name = 'runs') as tokens
FROM ...
```

**Active announcements:**
```sql
SELECT * FROM announcements
WHERE active = true
  AND (expires_at IS NULL OR expires_at > NOW())
ORDER BY created_at DESC;
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Normal users cannot access admin routes

*For any* valid JWT belonging to a `normal_user`, any request to any `/api/admin/*` endpoint should return HTTP 403.

**Validates: Requirements 2.1, 2.2**

---

### Property 2: Unauthenticated requests are rejected before admin check

*For any* request to any `/api/admin/*` endpoint with no Authorization header (or an invalid token), the response should be HTTP 401, not 403.

**Validates: Requirements 2.3**

---

### Property 3: Banned users cannot authenticate

*For any* user with a non-null `banned_at` timestamp, a login attempt with valid credentials should return HTTP 403 with a ban message, and no JWT should be issued.

**Validates: Requirements 3.5**

---

### Property 4: Ban/unban is a round trip

*For any* user, banning them and then unbanning them should result in `banned_at` and `ban_reason` both being null, restoring the user to their pre-ban authenticatable state.

**Validates: Requirements 3.4, 3.6**

---

### Property 5: Token grant increases token limit

*For any* user with an active subscription and any positive integer grant amount, performing a token grant should result in the subscription's `tokens_limit` increasing by exactly that amount.

**Validates: Requirements 4.2**

---

### Property 6: Token grant on inactive subscription is rejected

*For any* user with no active subscription, a token grant attempt should return HTTP 422.

**Validates: Requirements 4.3**

---

### Property 7: Every admin write action produces an audit log entry

*For any* admin write action (ban, unban, role change, token grant, subscription cancel, plan override, pipeline cancel, announcement create/deactivate), exactly one audit log entry should be created containing the correct `admin_user_id`, `action_type`, `target_entity`, and `target_entity_id`.

**Validates: Requirements 7.1, 7.2**

---

### Property 8: Active announcements are returned to dashboard; inactive/expired are not

*For any* set of announcements, the active announcements endpoint should return exactly those announcements where `active = true` AND (`expires_at` IS NULL OR `expires_at > NOW()`).

**Validates: Requirements 8.2, 8.5**

---

### Property 9: Last super_admin role removal is rejected

*For any* platform state where exactly one `super_admin` exists, attempting to change that user's role to `normal_user` should return HTTP 409 and leave the role unchanged.

**Validates: Requirements 3.8**

---

### Property 10: Role assignment defaults to normal_user

*For any* newly registered user, the `role` column should equal `normal_user`.

**Validates: Requirements 1.2**

---

## Error Handling

| Scenario | HTTP Status | Response |
|---|---|---|
| No/invalid JWT on any protected route | 401 | `{ error: "No token provided" }` or `{ error: "Invalid token" }` |
| Valid JWT but `normal_user` on `/api/admin/*` | 403 | `{ error: "Admin access required" }` |
| Banned user login attempt | 403 | `{ error: "Account banned", reason: "..." }` |
| Token grant with no active subscription | 422 | `{ error: "No active subscription for this user" }` |
| Removing last super_admin | 409 | `{ error: "Cannot remove the last super_admin" }` |
| Invalid role value in role update | 400 | `{ error: "Invalid role. Must be normal_user or super_admin" }` |
| Cancelling already-cancelled pipeline run | 409 | `{ error: "Pipeline run is not in a cancellable state" }` |
| Analytics query timeout (>2000ms) | 504 | `{ error: "Analytics query timed out" }` |

All admin write endpoints wrap their DB operations in a try/catch and return 500 on unexpected errors. Audit logging failures are logged to stderr but do not cause the primary operation to fail (best-effort logging to avoid blocking admin actions).

---

## Testing Strategy

### Unit Tests

Focus on specific examples and edge cases:

- `requireAdmin` middleware: returns 403 for `normal_user`, passes for `super_admin`, returns 403 when `role` is missing/null
- `authenticate` middleware: correctly reads `banned_at` and rejects banned users
- `auditLog` helper: inserts correct fields, handles DB errors gracefully
- Last-super-admin guard: correctly counts `super_admin` rows before allowing role change
- Announcement expiry filter: correctly excludes expired announcements in SQL query
- Token grant validation: rejects when no active subscription exists

### Property-Based Tests

Using **fast-check** (TypeScript/JavaScript PBT library) for both backend logic and frontend utilities.

Each property test runs a minimum of **100 iterations**.

Tag format: `// Feature: admin-access-control, Property N: <property_text>`

| Property | Test Description |
|---|---|
| P1 | Generate random `normal_user` JWTs, assert all `/api/admin/*` routes return 403 |
| P2 | Generate requests with missing/malformed tokens, assert 401 before admin check |
| P3 | Generate users with random `banned_at` values, assert login returns 403 |
| P4 | Generate random users, ban then unban, assert `banned_at` and `ban_reason` are null |
| P5 | Generate random active subscriptions and positive grant amounts, assert `tokens_limit` increases by exact amount |
| P6 | Generate users with no active subscription, assert token grant returns 422 |
| P7 | Generate random admin write actions, assert exactly one audit log entry per action with correct fields |
| P8 | Generate random announcement sets with varied `active`/`expires_at`, assert endpoint returns exactly the active non-expired subset |
| P9 | Generate platform states with exactly one super_admin, assert role removal returns 409 |
| P10 | Generate random registration payloads, assert resulting user has `role = 'normal_user'` |

### Integration Tests

- Full auth flow: register → login → access admin route as normal_user → 403
- Full admin flow: set role to super_admin → access admin route → 200
- Ban flow: ban user → attempt login → 403 → unban → login succeeds
- Announcement lifecycle: create → appears in dashboard → deactivate → disappears
- Audit log completeness: perform 5 different admin actions → audit log contains 5 entries in reverse chronological order
