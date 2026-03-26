# Requirements Document

## Introduction

This feature adds a role-based access control (RBAC) system to PipelineHub. Two roles are introduced: **Normal User** (existing behavior, unchanged) and **Super Admin** (full platform oversight). Super admins get a dedicated admin panel to manage users, subscriptions, bans, platform content, and operational health — without disrupting the regular user experience.

The feature also introduces several admin-specific capabilities suited to an AI-powered content generation platform: platform-wide usage analytics, token grant/revocation, pipeline monitoring, announcement broadcasting, and audit logging.

---

## Glossary

- **Admin_Panel**: The dedicated web interface accessible only to Super Admin users, separate from the regular dashboard.
- **Auth_Middleware**: The server-side middleware (`server/middleware/auth.js`) that validates JWT tokens and attaches user context to requests.
- **Admin_Middleware**: A server-side middleware that verifies the requesting user holds the `super_admin` role.
- **Normal_User**: A registered user with the default role, accessing only their own data and the standard dashboard.
- **Super_Admin**: A privileged user with the `super_admin` role who can access and manage all platform data via the Admin_Panel.
- **Ban**: A flag on a user account that prevents the user from authenticating or using the platform.
- **Token_Grant**: An administrative action that adds tokens to a user's active subscription balance outside of the normal billing cycle.
- **Audit_Log**: An immutable record of every administrative action taken by a Super_Admin, including the actor, target, action type, and timestamp.
- **Platform_Announcement**: A system-wide message created by a Super_Admin that is displayed to all Normal_Users upon login or dashboard load.

---

## Requirements

### Requirement 1: Role Assignment

**User Story:** As a platform operator, I want users to have an assigned role, so that the system can enforce different levels of access.

#### Acceptance Criteria

1. THE Auth_Middleware SHALL read the `role` column from the `users` table when authenticating any request.
2. WHEN a new user registers, THE System SHALL assign the `normal_user` role by default.
3. THE System SHALL support exactly two role values: `normal_user` and `super_admin`.
4. IF a user's `role` value is absent or unrecognized, THEN THE Auth_Middleware SHALL treat the user as a `normal_user`.

---

### Requirement 2: Admin Route Protection

**User Story:** As a platform operator, I want all admin API endpoints to be inaccessible to normal users, so that sensitive management actions are protected.

#### Acceptance Criteria

1. THE Admin_Middleware SHALL verify that `req.user.role` equals `super_admin` before allowing access to any `/api/admin/*` route.
2. IF a `normal_user` attempts to access any `/api/admin/*` route, THEN THE Admin_Middleware SHALL return HTTP 403 with an error message.
3. IF an unauthenticated request is made to any `/api/admin/*` route, THEN THE Auth_Middleware SHALL return HTTP 401 before the Admin_Middleware is invoked.
4. THE Admin_Panel frontend routes (e.g., `/admin/*`) SHALL redirect any non-`super_admin` user to `/dashboard` upon page load.

---

### Requirement 3: User Management

**User Story:** As a Super Admin, I want to view and manage all registered users, so that I can maintain platform health and handle abuse.

#### Acceptance Criteria

1. WHEN a Super_Admin requests the user list, THE Admin_Panel SHALL display all users including their name, email, role, registration date, subscription plan, and ban status.
2. THE Admin_Panel SHALL support filtering the user list by role, ban status, and subscription plan.
3. THE Admin_Panel SHALL support searching the user list by name or email with results returned within 500ms for datasets up to 100,000 users.
4. WHEN a Super_Admin bans a user, THE System SHALL set the user's `banned_at` timestamp and `ban_reason` in the database.
5. WHEN a banned user attempts to authenticate, THE Auth_Middleware SHALL return HTTP 403 with a message indicating the account is banned.
6. WHEN a Super_Admin unbans a user, THE System SHALL clear the user's `banned_at` and `ban_reason` fields.
7. WHEN a Super_Admin changes a user's role, THE System SHALL update the `role` column and record the change in the Audit_Log.
8. IF a Super_Admin attempts to remove the `super_admin` role from the last remaining Super_Admin account, THEN THE System SHALL return HTTP 409 and reject the change.

---

### Requirement 4: Subscription and Token Management

**User Story:** As a Super Admin, I want to manage user subscriptions and token balances, so that I can handle billing issues and reward users.

#### Acceptance Criteria

1. WHEN a Super_Admin views a user's detail page, THE Admin_Panel SHALL display the user's current subscription plan, status, billing cycle dates, token limit, and tokens used.
2. WHEN a Super_Admin performs a Token_Grant, THE System SHALL add the specified token amount to the user's active subscription `tokens_limit` and record the grant in the Audit_Log.
3. IF a Super_Admin attempts a Token_Grant for a user with no active subscription, THEN THE System SHALL return HTTP 422 with a descriptive error.
4. WHEN a Super_Admin cancels a user's subscription, THE System SHALL update the subscription `status` to `cancelled` and record the action in the Audit_Log.
5. WHEN a Super_Admin overrides a user's subscription plan, THE System SHALL update the `plan_id` and recalculate the `tokens_limit` based on the new plan.

---

### Requirement 5: Platform-Wide Usage Analytics

**User Story:** As a Super Admin, I want to see aggregated platform metrics, so that I can monitor growth, usage trends, and resource consumption.

#### Acceptance Criteria

1. THE Admin_Panel SHALL display a metrics dashboard showing: total registered users, active subscriptions, total tokens consumed in the current billing month, and total pipeline runs in the current billing month.
2. WHEN a Super_Admin views the analytics page, THE System SHALL return aggregated data grouped by day for the selected date range (default: last 30 days).
3. THE Admin_Panel SHALL display a breakdown of token consumption by pipeline type (e.g., script_generator, image_to_video).
4. THE Admin_Panel SHALL display a breakdown of new user registrations by day for the selected date range.
5. WHEN a Super_Admin requests analytics data, THE System SHALL return the response within 2000ms for date ranges up to 90 days.

---

### Requirement 6: Pipeline Run Monitoring

**User Story:** As a Super Admin, I want to monitor all pipeline runs across all users, so that I can identify failures, runaway jobs, and performance issues.

#### Acceptance Criteria

1. WHEN a Super_Admin views the pipeline monitor, THE Admin_Panel SHALL display all pipeline runs across all users, including user email, pipeline type, status, tokens consumed, and timestamps.
2. THE Admin_Panel SHALL support filtering pipeline runs by status (`pending`, `running`, `completed`, `failed`, `cancelled`) and by pipeline type.
3. WHEN a Super_Admin cancels a running pipeline run, THE System SHALL update the run's status to `cancelled` and record the action in the Audit_Log.
4. THE Admin_Panel SHALL highlight pipeline runs with `failed` status and display the associated `error_message`.

---

### Requirement 7: Audit Logging

**User Story:** As a platform operator, I want every admin action to be recorded, so that there is an immutable trail of changes for compliance and debugging.

#### Acceptance Criteria

1. THE System SHALL record an Audit_Log entry for every write action performed via any `/api/admin/*` endpoint.
2. EACH Audit_Log entry SHALL contain: `admin_user_id`, `action_type`, `target_entity`, `target_entity_id`, `before_state` (JSON), `after_state` (JSON), and `created_at`.
3. WHEN a Super_Admin views the audit log, THE Admin_Panel SHALL display entries in reverse chronological order with the admin's email, action type, target, and timestamp.
4. THE Admin_Panel SHALL support filtering the audit log by action type and by date range.
5. THE System SHALL retain Audit_Log entries for a minimum of 365 days.

---

### Requirement 8: Platform Announcements

**User Story:** As a Super Admin, I want to broadcast announcements to all users, so that I can communicate maintenance windows, new features, or policy changes.

#### Acceptance Criteria

1. WHEN a Super_Admin creates a Platform_Announcement, THE System SHALL store the announcement with a title, body, severity level (`info`, `warning`, `critical`), and optional expiry timestamp.
2. WHEN a Normal_User loads the dashboard, THE System SHALL return any active (non-expired) Platform_Announcements.
3. THE Dashboard SHALL display active Platform_Announcements in a dismissible banner at the top of the page.
4. WHEN a Super_Admin deactivates a Platform_Announcement, THE System SHALL set its `active` flag to false and stop returning it to users.
5. IF a Platform_Announcement has an expiry timestamp that has passed, THEN THE System SHALL treat it as inactive and exclude it from user-facing responses.

---

### Requirement 9: Admin Panel Navigation and Access

**User Story:** As a Super Admin, I want a dedicated admin interface separate from the regular dashboard, so that admin tools are clearly separated from the user experience.

#### Acceptance Criteria

1. THE Admin_Panel SHALL be accessible at the `/admin` route and SHALL NOT be linked from the regular user dashboard navigation.
2. WHEN a Super_Admin is logged in and visits `/dashboard`, THE Dashboard SHALL display a visible link or button to navigate to the Admin_Panel.
3. THE Admin_Panel SHALL include navigation sections for: Users, Subscriptions, Analytics, Pipeline Monitor, Announcements, and Audit Log.
4. WHEN a Super_Admin logs out from the Admin_Panel, THE System SHALL clear the session and redirect to `/auth/login`.
