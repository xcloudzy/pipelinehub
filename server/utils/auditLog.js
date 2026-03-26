const db = require('../config/database');

/**
 * Audit log utility
 * Records admin actions for compliance and traceability
 */

/**
 * Log an admin action to the audit_logs table.
 * Failures are logged to stderr but never thrown — audit logging must not block admin actions.
 *
 * @param {object} params
 * @param {number} params.adminUserId      - ID of the admin performing the action
 * @param {string} params.actionType       - e.g. 'ban_user', 'grant_tokens', 'change_role'
 * @param {string} params.targetEntity     - e.g. 'users', 'subscriptions', 'pipeline_runs'
 * @param {number} [params.targetEntityId] - Primary key of the affected row
 * @param {object} [params.beforeState]    - Snapshot of relevant fields before the change
 * @param {object} [params.afterState]     - Snapshot of relevant fields after the change
 */
async function logAdminAction({
  adminUserId,
  actionType,
  targetEntity,
  targetEntityId = null,
  beforeState = null,
  afterState = null,
}) {
  try {
    await db.query(
      `INSERT INTO audit_logs
         (admin_user_id, action_type, target_entity, target_entity_id, before_state, after_state)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        adminUserId,
        actionType,
        targetEntity,
        targetEntityId,
        beforeState ? JSON.stringify(beforeState) : null,
        afterState ? JSON.stringify(afterState) : null,
      ]
    );
  } catch (error) {
    console.error('Audit log error:', error);
    // Intentionally not re-throwing — audit failures must not block admin actions
  }
}

module.exports = { logAdminAction };
