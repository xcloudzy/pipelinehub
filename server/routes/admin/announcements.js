const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { logAdminAction } = require('../../utils/auditLog');

const VALID_SEVERITIES = ['info', 'warning', 'critical'];

// GET /api/admin/announcements — all announcements
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT a.*, u.email as created_by_email
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       ORDER BY a.created_at DESC`
    );
    res.json({ announcements: result.rows });
  } catch (error) {
    console.error('Admin get announcements error:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

// POST /api/admin/announcements — create announcement
router.post('/', async (req, res) => {
  try {
    const { title, body, severity, expires_at } = req.body;

    if (!VALID_SEVERITIES.includes(severity)) {
      return res.status(400).json({ error: 'Invalid severity. Must be info, warning, or critical' });
    }

    const result = await db.query(
      `INSERT INTO announcements (title, body, severity, expires_at, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [title, body, severity, expires_at || null, req.user.id]
    );

    const announcement = result.rows[0];

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'create_announcement',
      targetEntity: 'announcements',
      targetEntityId: announcement.id,
      afterState: { title, body, severity, expires_at: expires_at || null },
    });

    res.status(201).json({ announcement });
  } catch (error) {
    console.error('Admin create announcement error:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

// PUT /api/admin/announcements/:id/deactivate — set active = false
router.put('/:id/deactivate', async (req, res) => {
  try {
    const { id } = req.params;

    const beforeResult = await db.query(
      'SELECT * FROM announcements WHERE id = $1',
      [id]
    );

    if (beforeResult.rows.length === 0) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    const before = beforeResult.rows[0];

    await db.query(
      'UPDATE announcements SET active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'deactivate_announcement',
      targetEntity: 'announcements',
      targetEntityId: parseInt(id),
      beforeState: { active: before.active },
      afterState: { active: false },
    });

    res.json({ message: 'Announcement deactivated successfully' });
  } catch (error) {
    console.error('Admin deactivate announcement error:', error);
    res.status(500).json({ error: 'Failed to deactivate announcement' });
  }
});

module.exports = router;
