const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { logAdminAction } = require('../../utils/auditLog');

const VALID_ROLES = ['normal_user', 'super_admin'];

// GET /api/admin/users — paginated, filterable, searchable
router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const role = req.query.role || null;
    const search = req.query.search || null;

    // banned filter: accept 'true'/'false' string or boolean
    let banned = null;
    if (req.query.banned === 'true') banned = true;
    else if (req.query.banned === 'false') banned = false;

    const usersResult = await db.query(
      `SELECT u.id, u.email, u.name, u.role, u.created_at, u.banned_at,
              s.status as sub_status, p.name as plan_name
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id AND s.status = 'active'
       LEFT JOIN plans p ON p.id = s.plan_id
       WHERE ($1::text IS NULL OR u.role = $1)
         AND ($2::boolean IS NULL OR (u.banned_at IS NOT NULL) = $2)
         AND ($3::text IS NULL OR u.email ILIKE '%' || $3 || '%' OR u.name ILIKE '%' || $3 || '%')
       ORDER BY u.created_at DESC
       LIMIT $4 OFFSET $5`,
      [role, banned, search, limit, offset]
    );

    const countResult = await db.query(
      `SELECT COUNT(*) as total
       FROM users u
       WHERE ($1::text IS NULL OR u.role = $1)
         AND ($2::boolean IS NULL OR (u.banned_at IS NOT NULL) = $2)
         AND ($3::text IS NULL OR u.email ILIKE '%' || $3 || '%' OR u.name ILIKE '%' || $3 || '%')`,
      [role, banned, search]
    );

    const total = parseInt(countResult.rows[0].total);

    res.json({
      users: usersResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Admin get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/admin/users/:id — user detail with subscription info
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const userResult = await db.query(
      `SELECT u.id, u.email, u.name, u.role, u.created_at, u.banned_at, u.ban_reason
       FROM users u
       WHERE u.id = $1`,
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    const subResult = await db.query(
      `SELECT s.id, s.status, s.tokens_limit, s.tokens_used,
              s.billing_cycle_start, s.billing_cycle_end,
              p.name as plan_name, p.id as plan_id
       FROM subscriptions s
       LEFT JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC
       LIMIT 1`,
      [id]
    );

    res.json({
      ...user,
      subscription: subResult.rows[0] || null,
    });
  } catch (error) {
    console.error('Admin get user detail error:', error);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

// POST /api/admin/users/:id/ban
router.post('/:id/ban', async (req, res) => {
  try {
    const { id } = req.params;
    const { ban_reason } = req.body;

    const beforeResult = await db.query(
      'SELECT id, email, role, banned_at, ban_reason FROM users WHERE id = $1',
      [id]
    );

    if (beforeResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const before = beforeResult.rows[0];
    const now = new Date();

    await db.query(
      'UPDATE users SET banned_at = $1, ban_reason = $2 WHERE id = $3',
      [now, ban_reason || null, id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'ban_user',
      targetEntity: 'users',
      targetEntityId: parseInt(id),
      beforeState: { banned_at: before.banned_at, ban_reason: before.ban_reason },
      afterState: { banned_at: now, ban_reason: ban_reason || null },
    });

    res.json({ message: 'User banned successfully' });
  } catch (error) {
    console.error('Admin ban user error:', error);
    res.status(500).json({ error: 'Failed to ban user' });
  }
});

// POST /api/admin/users/:id/unban
router.post('/:id/unban', async (req, res) => {
  try {
    const { id } = req.params;

    const beforeResult = await db.query(
      'SELECT id, email, role, banned_at, ban_reason FROM users WHERE id = $1',
      [id]
    );

    if (beforeResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const before = beforeResult.rows[0];

    await db.query(
      'UPDATE users SET banned_at = NULL, ban_reason = NULL WHERE id = $1',
      [id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'unban_user',
      targetEntity: 'users',
      targetEntityId: parseInt(id),
      beforeState: { banned_at: before.banned_at, ban_reason: before.ban_reason },
      afterState: { banned_at: null, ban_reason: null },
    });

    res.json({ message: 'User unbanned successfully' });
  } catch (error) {
    console.error('Admin unban user error:', error);
    res.status(500).json({ error: 'Failed to unban user' });
  }
});

// PUT /api/admin/users/:id/role
router.put('/:id/role', async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be normal_user or super_admin' });
    }

    const userResult = await db.query(
      'SELECT id, email, role FROM users WHERE id = $1',
      [id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Guard: prevent removing the last super_admin
    if (user.role === 'super_admin' && role !== 'super_admin') {
      const countResult = await db.query(
        "SELECT COUNT(*) as count FROM users WHERE role = 'super_admin'"
      );
      if (parseInt(countResult.rows[0].count) === 1) {
        return res.status(409).json({ error: 'Cannot remove the last super_admin' });
      }
    }

    await db.query('UPDATE users SET role = $1 WHERE id = $2', [role, id]);

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'change_role',
      targetEntity: 'users',
      targetEntityId: parseInt(id),
      beforeState: { role: user.role },
      afterState: { role },
    });

    res.json({ message: 'Role updated successfully' });
  } catch (error) {
    console.error('Admin change role error:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

module.exports = router;
