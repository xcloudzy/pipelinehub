const express = require('express');
const router = express.Router();
const db = require('../../config/database');

// GET /api/admin/analytics/summary
// Returns: total users, active subscriptions, tokens this month, runs this month
router.get('/summary', async (req, res) => {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [usersResult, subsResult, tokensResult, runsResult] = await Promise.all([
      db.query('SELECT COUNT(*) as total FROM users'),
      db.query("SELECT COUNT(*) as total FROM subscriptions WHERE status = 'active'"),
      db.query(
        'SELECT COALESCE(SUM(tokens_consumed), 0) as total FROM token_usage_logs WHERE created_at >= $1',
        [monthStart]
      ),
      db.query(
        'SELECT COUNT(*) as total FROM pipeline_runs WHERE created_at >= $1',
        [monthStart]
      ),
    ]);

    res.json({
      total_users: parseInt(usersResult.rows[0].total),
      active_subscriptions: parseInt(subsResult.rows[0].total),
      tokens_consumed_this_month: parseInt(tokensResult.rows[0].total),
      pipeline_runs_this_month: parseInt(runsResult.rows[0].total),
    });
  } catch (error) {
    console.error('Admin analytics summary error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics summary' });
  }
});

// GET /api/admin/analytics/daily
// Query params: start, end (ISO date strings, default last 30 days)
// Returns per-day: new_users, tokens_consumed, pipeline_runs, token_breakdown_by_pipeline_type
router.get('/daily', async (req, res) => {
  try {
    const now = new Date();
    const defaultStart = new Date(now);
    defaultStart.setDate(defaultStart.getDate() - 29);

    const start = req.query.start ? new Date(req.query.start) : defaultStart;
    const end = req.query.end ? new Date(req.query.end) : now;

    // Validate dates
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Invalid date format. Use ISO 8601 (e.g. 2024-01-01)' });
    }

    if (start > end) {
      return res.status(400).json({ error: 'start must be before end' });
    }

    // Clamp end to end-of-day
    const endOfDay = new Date(end);
    endOfDay.setHours(23, 59, 59, 999);

    const [newUsersResult, tokensResult, runsResult, breakdownResult] = await Promise.all([
      // New users per day
      db.query(
        `SELECT DATE(created_at) as day, COUNT(*) as new_users
         FROM users
         WHERE created_at >= $1 AND created_at <= $2
         GROUP BY DATE(created_at)
         ORDER BY day`,
        [start, endOfDay]
      ),

      // Tokens consumed per day (from token_usage_logs)
      db.query(
        `SELECT DATE(created_at) as day, COALESCE(SUM(tokens_consumed), 0) as tokens_consumed
         FROM token_usage_logs
         WHERE created_at >= $1 AND created_at <= $2
         GROUP BY DATE(created_at)
         ORDER BY day`,
        [start, endOfDay]
      ),

      // Pipeline runs per day
      db.query(
        `SELECT DATE(created_at) as day, COUNT(*) as pipeline_runs
         FROM pipeline_runs
         WHERE created_at >= $1 AND created_at <= $2
         GROUP BY DATE(created_at)
         ORDER BY day`,
        [start, endOfDay]
      ),

      // Token consumption breakdown by pipeline type per day
      db.query(
        `SELECT DATE(tul.created_at) as day,
                pt.name as pipeline_type,
                pt.display_name,
                COALESCE(SUM(tul.tokens_consumed), 0) as tokens_consumed
         FROM token_usage_logs tul
         JOIN pipeline_runs pr ON pr.id = tul.pipeline_run_id
         JOIN pipelines p ON p.id = pr.pipeline_id
         JOIN pipeline_types pt ON pt.id = p.pipeline_type_id
         WHERE tul.created_at >= $1 AND tul.created_at <= $2
         GROUP BY DATE(tul.created_at), pt.name, pt.display_name
         ORDER BY day, pt.name`,
        [start, endOfDay]
      ),
    ]);

    // Build a sparse map — only include days that have actual data
    const days = {};

    const toKey = (day) => day instanceof Date
      ? day.toISOString().slice(0, 10)
      : String(day).slice(0, 10);

    // Merge new users
    for (const row of newUsersResult.rows) {
      const key = toKey(row.day);
      if (!days[key]) days[key] = { day: key, new_users: 0, tokens_consumed: 0, pipeline_runs: 0, token_breakdown: {} };
      days[key].new_users = parseInt(row.new_users);
    }

    // Merge tokens consumed
    for (const row of tokensResult.rows) {
      const key = toKey(row.day);
      if (!days[key]) days[key] = { day: key, new_users: 0, tokens_consumed: 0, pipeline_runs: 0, token_breakdown: {} };
      days[key].tokens_consumed = parseInt(row.tokens_consumed);
    }

    // Merge pipeline runs
    for (const row of runsResult.rows) {
      const key = toKey(row.day);
      if (!days[key]) days[key] = { day: key, new_users: 0, tokens_consumed: 0, pipeline_runs: 0, token_breakdown: {} };
      days[key].pipeline_runs = parseInt(row.pipeline_runs);
    }

    // Merge pipeline type breakdown
    for (const row of breakdownResult.rows) {
      const key = toKey(row.day);
      if (!days[key]) days[key] = { day: key, new_users: 0, tokens_consumed: 0, pipeline_runs: 0, token_breakdown: {} };
      days[key].token_breakdown[row.pipeline_type] = {
        display_name: row.display_name,
        tokens_consumed: parseInt(row.tokens_consumed),
      };
    }

    // Convert token_breakdown from object to array for consistent serialization
    const daily = Object.values(days).map((d) => ({
      ...d,
      token_breakdown: Object.entries(d.token_breakdown).map(([name, val]) => ({
        pipeline_type: name,
        display_name: val.display_name,
        tokens_consumed: val.tokens_consumed,
      })),
    }));

    res.json({ daily, start: start.toISOString().slice(0, 10), end: endOfDay.toISOString().slice(0, 10) });
  } catch (error) {
    console.error('Admin analytics daily error:', error);
    res.status(500).json({ error: 'Failed to fetch daily analytics' });
  }
});

module.exports = router;
