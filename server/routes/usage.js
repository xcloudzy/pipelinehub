const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');
const TokenTracker = require('../utils/tokenTracker');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/usage/stats
 * Get user's token usage statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const { period = 'month' } = req.query;

    // Get current subscription
    const subResult = await db.query(
      `SELECT tokens_limit, tokens_used, billing_cycle_start, billing_cycle_end
       FROM subscriptions
       WHERE user_id = $1 AND status = 'active'
       AND billing_cycle_start <= NOW() AND billing_cycle_end >= NOW()
       LIMIT 1`,
      [req.user.id]
    );

    const subscription = subResult.rows[0] || null;

    // Get usage breakdown
    const usageStats = await TokenTracker.getUsageStats(req.user.id, period);

    // Get total tokens used
    const totalTokens = usageStats.reduce((sum, stat) => sum + parseInt(stat.total_tokens), 0);

    res.json({
      subscription: subscription ? {
        tokens_limit: subscription.tokens_limit,
        tokens_used: subscription.tokens_used,
        tokens_remaining: subscription.tokens_limit - subscription.tokens_used,
        usage_percent: (subscription.tokens_used / subscription.tokens_limit * 100).toFixed(2),
        billing_cycle_start: subscription.billing_cycle_start,
        billing_cycle_end: subscription.billing_cycle_end,
      } : null,
      usage_breakdown: usageStats,
      total_tokens_period: totalTokens,
      period,
    });
  } catch (error) {
    console.error('Error fetching usage stats:', error);
    res.status(500).json({ error: 'Failed to fetch usage stats' });
  }
});

/**
 * GET /api/usage/history
 * Get detailed token usage history
 */
router.get('/history', async (req, res) => {
  try {
    const { limit = 100, offset = 0 } = req.query;

    const result = await db.query(
      `SELECT 
         tul.id,
         tul.operation,
         tul.model,
         tul.tokens_consumed,
         tul.created_at,
         pr.id as pipeline_run_id,
         p.name as pipeline_name
       FROM token_usage_logs tul
       LEFT JOIN pipeline_runs pr ON tul.pipeline_run_id = pr.id
       LEFT JOIN pipelines p ON pr.pipeline_id = p.id
       WHERE tul.user_id = $1
       ORDER BY tul.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    );

    // Get total count
    const countResult = await db.query(
      'SELECT COUNT(*) FROM token_usage_logs WHERE user_id = $1',
      [req.user.id]
    );

    res.json({
      history: result.rows,
      total: parseInt(countResult.rows[0].count),
      limit: parseInt(limit),
      offset: parseInt(offset),
    });
  } catch (error) {
    console.error('Error fetching usage history:', error);
    res.status(500).json({ error: 'Failed to fetch usage history' });
  }
});

/**
 * GET /api/usage/daily
 * Get daily token usage for charts
 */
router.get('/daily', async (req, res) => {
  try {
    const { days = 30 } = req.query;

    const result = await db.query(
      `SELECT 
         DATE(created_at) as date,
         SUM(tokens_consumed) as total_tokens,
         COUNT(*) as operation_count
       FROM token_usage_logs
       WHERE user_id = $1
       AND created_at >= NOW() - INTERVAL '${parseInt(days)} days'
       GROUP BY DATE(created_at)
       ORDER BY date DESC`,
      [req.user.id]
    );

    res.json({ daily_usage: result.rows });
  } catch (error) {
    console.error('Error fetching daily usage:', error);
    res.status(500).json({ error: 'Failed to fetch daily usage' });
  }
});

module.exports = router;
