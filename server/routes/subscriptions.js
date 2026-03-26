const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/subscriptions/plans
 * Get all available subscription plans
 */
router.get('/plans', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, price_monthly, tokens_per_month, description FROM plans WHERE active = true ORDER BY price_monthly ASC'
    );
    res.json({ plans: result.rows });
  } catch (error) {
    console.error('Error fetching plans:', error);
    res.status(500).json({ error: 'Failed to fetch plans' });
  }
});

/**
 * GET /api/subscriptions/current
 * Get user's current subscription
 */
router.get('/current', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT s.*, p.name as plan_name, p.price_monthly, p.tokens_per_month
       FROM subscriptions s
       JOIN plans p ON s.plan_id = p.id
       WHERE s.user_id = $1 
       AND s.status = 'active'
       AND s.billing_cycle_start <= NOW()
       AND s.billing_cycle_end >= NOW()
       LIMIT 1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.json({ subscription: null });
    }

    const subscription = result.rows[0];
    const tokensRemaining = subscription.tokens_limit - subscription.tokens_used;
    const usagePercent = (subscription.tokens_used / subscription.tokens_limit * 100).toFixed(2);

    res.json({
      subscription: {
        ...subscription,
        tokens_remaining: tokensRemaining,
        usage_percent: parseFloat(usagePercent),
      },
    });
  } catch (error) {
    console.error('Error fetching subscription:', error);
    res.status(500).json({ error: 'Failed to fetch subscription' });
  }
});

/**
 * POST /api/subscriptions/checkout
 * Create Stripe checkout session
 */
router.post('/checkout', authenticate, async (req, res) => {
  try {
    const { plan_id } = req.body;

    if (!plan_id) {
      return res.status(400).json({ error: 'plan_id is required' });
    }

    // Check if Stripe is configured
    if (!process.env.STRIPE_SECRET_KEY) {
      // Fallback to simple subscription (no payment)
      return router.post('/subscribe')(req, res);
    }

    const session = await stripeService.createCheckoutSession(req.user.id, plan_id);

    res.json({
      checkout_url: session.url,
      session_id: session.id,
    });
  } catch (error) {
    console.error('Error creating checkout session:', error);
    res.status(500).json({ error: 'Failed to create checkout session' });
  }
});

/**
 * POST /api/subscriptions/subscribe
 * Create a new subscription (simplified - no Stripe integration yet)
 */
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    const { plan_id } = req.body;

    if (!plan_id) {
      return res.status(400).json({ error: 'plan_id is required' });
    }

    // Check if plan exists
    const planResult = await db.query(
      'SELECT * FROM plans WHERE id = $1 AND active = true',
      [plan_id]
    );

    if (planResult.rows.length === 0) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    const plan = planResult.rows[0];

    // Check if user already has active subscription
    const existingResult = await db.query(
      `SELECT id FROM subscriptions 
       WHERE user_id = $1 
       AND status = 'active'
       AND billing_cycle_end >= NOW()`,
      [req.user.id]
    );

    if (existingResult.rows.length > 0) {
      return res.status(400).json({ 
        error: 'You already have an active subscription',
        message: 'Cancel your current subscription before subscribing to a new plan'
      });
    }

    // Create subscription (30-day billing cycle)
    const billingStart = new Date();
    const billingEnd = new Date();
    billingEnd.setDate(billingEnd.getDate() + 30);

    const result = await db.query(
      `INSERT INTO subscriptions 
       (user_id, plan_id, status, tokens_limit, tokens_used, billing_cycle_start, billing_cycle_end)
       VALUES ($1, $2, 'active', $3, 0, $4, $5)
       RETURNING *`,
      [req.user.id, plan_id, plan.tokens_per_month, billingStart, billingEnd]
    );

    // Send subscription confirmation email
    const emailService = require('../services/emailService');
    const userResult = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    emailService.sendSubscriptionEmail(userResult.rows[0], result.rows[0], plan).catch(err =>
      console.error('Failed to send subscription email:', err)
    );

    res.status(201).json({
      message: 'Subscription created successfully',
      subscription: result.rows[0],
    });
  } catch (error) {
    console.error('Error creating subscription:', error);
    res.status(500).json({ error: 'Failed to create subscription' });
  }
});

/**
 * POST /api/subscriptions/cancel
 * Cancel current subscription
 */
router.post('/cancel', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE subscriptions 
       SET status = 'cancelled', updated_at = NOW()
       WHERE user_id = $1 
       AND status = 'active'
       AND billing_cycle_end >= NOW()
       RETURNING *`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No active subscription found' });
    }

    res.json({
      message: 'Subscription cancelled successfully',
      subscription: result.rows[0],
    });
  } catch (error) {
    console.error('Error cancelling subscription:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

module.exports = router;
