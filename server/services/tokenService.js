const db = require('../config/database');

/**
 * Check if user has enough tokens
 */
async function hasEnoughTokens(userId, requiredTokens) {
  try {
    const result = await db.query(
      `SELECT tokens_limit, tokens_used FROM subscriptions 
       WHERE user_id = $1 AND status = 'active'
       AND billing_cycle_start <= NOW() AND billing_cycle_end >= NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      // No active subscription — auto-provision Starter plan for this user
      const planResult = await db.query("SELECT id, tokens_per_month FROM plans WHERE name = 'Starter' LIMIT 1");
      if (planResult.rows.length > 0) {
        const plan = planResult.rows[0];
        const now = new Date();
        const cycleEnd = new Date(now);
        cycleEnd.setMonth(cycleEnd.getMonth() + 1);
        await db.query(
          `INSERT INTO subscriptions (user_id, plan_id, status, tokens_limit, tokens_used, billing_cycle_start, billing_cycle_end)
           VALUES ($1, $2, 'active', $3, 0, $4, $5)`,
          [userId, plan.id, plan.tokens_per_month, now, cycleEnd]
        );
        return true; // freshly provisioned, definitely has tokens
      }
      return false;
    }

    const remaining = result.rows[0].tokens_limit - result.rows[0].tokens_used;
    return remaining >= requiredTokens;
  } catch (error) {
    console.error('Error checking token balance:', error);
    throw error;
  }
}

/**
 * Deduct tokens from user's balance
 */
async function deductTokens(userId, amount, operationType, metadata = {}) {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    // Deduct tokens from subscription
    const updateResult = await client.query(
      `UPDATE subscriptions 
       SET tokens_used = tokens_used + $1
       WHERE user_id = $2 AND status = $3
         AND billing_cycle_start <= NOW() AND billing_cycle_end >= NOW()
         AND (tokens_limit - tokens_used) >= $1
       RETURNING (tokens_limit - tokens_used) as remaining_balance`,
      [amount, userId, 'active']
    );

    if (updateResult.rows.length === 0) {
      throw new Error('Insufficient tokens or no active subscription');
    }

    // Log usage
    await client.query(
      `INSERT INTO token_usage_logs (user_id, operation, tokens_consumed, metadata, created_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [userId, operationType, amount, JSON.stringify(metadata)]
    );

    await client.query('COMMIT');

    return {
      success: true,
      remainingBalance: updateResult.rows[0].remaining_balance,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error deducting tokens:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get user's current token balance
 */
async function getTokenBalance(userId) {
  try {
    const result = await db.query(
      'SELECT tokens_limit, tokens_used FROM subscriptions WHERE user_id = $1 AND status = $2',
      [userId, 'active']
    );

    if (result.rows.length === 0) {
      return { balance: 0, used: 0 };
    }

    const remaining = result.rows[0].tokens_limit - result.rows[0].tokens_used;
    return {
      balance: remaining,
      used: result.rows[0].tokens_used,
    };
  } catch (error) {
    console.error('Error getting token balance:', error);
    throw error;
  }
}

/**
 * Get token usage history
 */
async function getTokenUsageHistory(userId, limit = 50) {
  try {
    const result = await db.query(
      `SELECT tokens_consumed, operation, metadata, created_at
       FROM token_usage_logs
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [userId, limit]
    );

    return result.rows;
  } catch (error) {
    console.error('Error getting token usage history:', error);
    throw error;
  }
}

module.exports = {
  hasEnoughTokens,
  deductTokens,
  getTokenBalance,
  getTokenUsageHistory,
};
