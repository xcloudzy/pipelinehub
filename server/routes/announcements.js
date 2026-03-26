const express = require('express');
const router = express.Router();
const db = require('../config/database');

// GET /api/announcements/active — public, no auth required
router.get('/active', async (req, res) => {
  try {
    const result = await db.query(
      `SELECT * FROM announcements
       WHERE active = true
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC`
    );
    res.json({ announcements: result.rows });
  } catch (error) {
    console.error('Get active announcements error:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

module.exports = router;
