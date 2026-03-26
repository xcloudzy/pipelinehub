const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { logAdminAction } = require('../../utils/auditLog');

// GET /api/admin/subscriptions/:userId
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;

    const result = await db.query(
      `SELECT s.id, s.status, s.tokens_limit, s.tokens_used,
              s.billing_cycle_start, s.billing_cycle_end, s.created_at,
              p.id as plan_id, p.name as plan_name, p.tokens_per_month
       FROM subscriptions s
       LEFT JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC`,
      [userId]
    );

    res.json({ subscriptions: result.rows });
  } catch (error) {
    console.error('Admin get subscriptions error:', error);
    res.status(500).json({ error: 'Failed to fetch subscriptions' });
  }
});

// POST /api/admin/subscriptions/:userId/grant-tokens
router.post('/:userId/grant-tokens', async (req, res) => {
  try {
    const { userId } = req.params;
    const { amount } = req.body;

    const subResult = await db.query(
      `SELECT id, tokens_limit, tokens_used FROM subscriptions
       WHERE user_id = $1 AND status = 'active'
       LIMIT 1`,
      [userId]
    );

    if (subResult.rows.length === 0) {
      return res.status(422).json({ error: 'No active subscription for this user' });
    }

    const sub = subResult.rows[0];
    const newLimit = sub.tokens_limit + amount;

    await db.query(
      'UPDATE subscriptions SET tokens_limit = $1 WHERE id = $2',
      [newLimit, sub.id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'grant_tokens',
      targetEntity: 'subscriptions',
      targetEntityId: sub.id,
      beforeState: { tokens_limit: sub.tokens_limit },
      afterState: { tokens_limit: newLimit },
    });

    res.json({ message: 'Tokens granted successfully', tokens_limit: newLimit });
  } catch (error) {
    console.error('Admin grant tokens error:', error);
    res.status(500).json({ error: 'Failed to grant tokens' });
  }
});

// POST /api/admin/subscriptions/:userId/cancel
router.post('/:userId/cancel', async (req, res) => {
  try {
    const { userId } = req.params;

    const subResult = await db.query(
      `SELECT id, status FROM subscriptions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (subResult.rows.length === 0) {
      return res.status(404).json({ error: 'No subscription found for this user' });
    }

    const sub = subResult.rows[0];

    await db.query(
      "UPDATE subscriptions SET status = 'cancelled' WHERE id = $1",
      [sub.id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'cancel_subscription',
      targetEntity: 'subscriptions',
      targetEntityId: sub.id,
      beforeState: { status: sub.status },
      afterState: { status: 'cancelled' },
    });

    res.json({ message: 'Subscription cancelled successfully' });
  } catch (error) {
    console.error('Admin cancel subscription error:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

// PUT /api/admin/subscriptions/:userId/plan
router.put('/:userId/plan', async (req, res) => {
  try {
    const { userId } = req.params;
    const { plan_id } = req.body;

    const planResult = await db.query(
      'SELECT id, name, tokens_per_month FROM plans WHERE id = $1',
      [plan_id]
    );

    if (planResult.rows.length === 0) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    const plan = planResult.rows[0];

    const subResult = await db.query(
      `SELECT id, plan_id, tokens_limit FROM subscriptions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (subResult.rows.length === 0) {
      return res.status(404).json({ error: 'No subscription found for this user' });
    }

    const sub = subResult.rows[0];

    await db.query(
      'UPDATE subscriptions SET plan_id = $1, tokens_limit = $2 WHERE id = $3',
      [plan.id, plan.tokens_per_month, sub.id]
    );

    await logAdminAction({
      adminUserId: req.user.id,
      actionType: 'change_plan',
      targetEntity: 'subscriptions',
      targetEntityId: sub.id,
      beforeState: { plan_id: sub.plan_id, tokens_limit: sub.tokens_limit },
      afterState: { plan_id: plan.id, tokens_limit: plan.tokens_per_month },
    });

    res.json({
      message: 'Subscription plan updated successfully',
      plan_id: plan.id,
      tokens_limit: plan.tokens_per_month,
    });
  } catch (error) {
    console.error('Admin change plan error:', error);
    res.status(500).json({ error: 'Failed to update subscription plan' });
  }
});

module.exports = router;
