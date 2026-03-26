const express = require('express');
const router = express.Router();
const db = require('../../config/database');

// GET /api/admin/audit-log
// Query params: action_type, start (ISO date), end (ISO date), page, limit
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 50));
    const offset = (page - 1) * limit;

    const actionType = req.query.action_type || null;
    const start = req.query.start || null;
    const end = req.query.end || null;

    const logsResult = await db.query(
      `SELECT al.id, al.admin_user_id, u.email AS admin_email,
              al.action_type, al.target_entity, al.target_entity_id,
              al.before_state, al.after_state, al.created_at
       FROM audit_logs al
       JOIN users u ON u.id = al.admin_user_id
       WHERE ($1::text IS NULL OR al.action_type = $1)
         AND ($2::timestamp IS NULL OR al.created_at >= $2::timestamp)
         AND ($3::timestamp IS NULL OR al.created_at <= $3::timestamp)
       ORDER BY al.created_at DESC
       LIMIT $4 OFFSET $5`,
      [actionType, start, end, limit, offset]
    );

    const countResult = await db.query(
      `SELECT COUNT(*) AS total
       FROM audit_logs al
       WHERE ($1::text IS NULL OR al.action_type = $1)
         AND ($2::timestamp IS NULL OR al.created_at >= $2::timestamp)
         AND ($3::timestamp IS NULL OR al.created_at <= $3::timestamp)`,
      [actionType, start, end]
    );

    const total = parseInt(countResult.rows[0].total);

    res.json({
      logs: logsResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Admin get audit log error:', error);
    res.status(500).json({ error: 'Failed to fetch audit log' });
  }
});

module.exports = router;
