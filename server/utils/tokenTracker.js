const db = require('../config/database');

/**
 * Token tracking utility
 * Wraps LLM calls and logs token consumption
 */
class TokenTracker {
  /**
   * Track token usage for an operation
   * @param {number} userId - User ID
   * @param {number} pipelineRunId - Pipeline run ID
   * @param {string} operation - Operation name (e.g., 'research', 'script_generation')
   * @param {string} model - Model name
   * @param {number} tokensConsumed - Number of tokens used
   * @param {object} metadata - Additional metadata
   */
  static async logUsage(userId, pipelineRunId, operation, model, tokensConsumed, metadata = {}) {
    try {
      await db.query(
        `INSERT INTO token_usage_logs 
         (user_id, pipeline_run_id, operation, model, tokens_consumed, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, pipelineRunId, operation, model, tokensConsumed, JSON.stringify(metadata)]
      );

      // Update pipeline run total
      await db.query(
        `UPDATE pipeline_runs 
         SET tokens_consumed = tokens_consumed + $1 
         WHERE id = $2`,
        [tokensConsumed, pipelineRunId]
      );

      // Update user subscription usage
      await db.query(
        `UPDATE subscriptions 
         SET tokens_used = tokens_used + $1 
         WHERE user_id = $2 
         AND status = 'active' 
         AND billing_cycle_start <= NOW() 
         AND billing_cycle_end >= NOW()`,
        [tokensConsumed, userId]
      );

      return true;
    } catch (error) {
      console.error('Error logging token usage:', error);
      throw error;
    }
  }

  /**
   * Check if user has enough tokens
   * @param {number} userId - User ID
   * @param {number} estimatedTokens - Estimated tokens needed
   * @returns {Promise<{allowed: boolean, remaining: number}>}
   */
  static async checkQuota(userId, estimatedTokens = 0) {
    try {
      const result = await db.query(
        `SELECT tokens_limit, tokens_used 
         FROM subscriptions 
         WHERE user_id = $1 
         AND status = 'active' 
         AND billing_cycle_start <= NOW() 
         AND billing_cycle_end >= NOW()
         LIMIT 1`,
        [userId]
      );

      if (result.rows.length === 0) {
        return { allowed: false, remaining: 0, reason: 'No active subscription' };
      }

      const { tokens_limit, tokens_used } = result.rows[0];
      const remaining = tokens_limit - tokens_used;

      return {
        allowed: remaining >= estimatedTokens,
        remaining,
        limit: tokens_limit,
        used: tokens_used,
      };
    } catch (error) {
      console.error('Error checking quota:', error);
      throw error;
    }
  }

  /**
   * Get user's token usage stats
   * @param {number} userId - User ID
   * @param {string} period - 'day', 'week', 'month', 'all'
   */
  static async getUsageStats(userId, period = 'month') {
    const periodMap = {
      day: "created_at >= NOW() - INTERVAL '1 day'",
      week: "created_at >= NOW() - INTERVAL '7 days'",
      month: "created_at >= NOW() - INTERVAL '30 days'",
      all: '1=1',
    };

    const whereClause = periodMap[period] || periodMap.month;

    try {
      const result = await db.query(
        `SELECT 
           operation,
           model,
           SUM(tokens_consumed) as total_tokens,
           COUNT(*) as operation_count
         FROM token_usage_logs
         WHERE user_id = $1 AND ${whereClause}
         GROUP BY operation, model
         ORDER BY total_tokens DESC`,
        [userId]
      );

      return result.rows;
    } catch (error) {
      console.error('Error getting usage stats:', error);
      throw error;
    }
  }
}

module.exports = TokenTracker;
